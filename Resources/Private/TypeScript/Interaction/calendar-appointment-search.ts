import type {Calendar} from '@event-calendar/core';
import {formatLocalCalendarDate} from '../Filter/Services/calendar-date-utils';
import type {CalendarAppointmentSearchSelection} from '../Filter/calendar-filter-state';
import type {CalendarEventData} from '../Rendering/calendar-event-data';
import type {CalendarListScrollController} from './calendar-list-scroll-controller';

type CalendarAppointmentSearchOptions = {
    calendar: Calendar;
    container: HTMLElement;
    listScrollController: CalendarListScrollController;
    timeSlotMinutes: number;
};

export type CalendarAppointmentSearchController = {
    datesSet: () => void;
    eventDidMount: (event: CalendarEventData, element: HTMLElement) => void;
    eventsLoaded: (events: CalendarEventData[]) => void;
    handleSelection: (event: Event) => void;
    destroy: () => void;
};

const SEARCH_TARGET_CLASS = 'xima-calendar-event--search-target';
const SEARCH_HIGHLIGHT_DURATION = 2500;
const SEARCH_RETRY_LIMIT = 20;

export const createCalendarAppointmentSearchController = ({
    calendar,
    container,
    listScrollController,
    timeSlotMinutes,
}: CalendarAppointmentSearchOptions): CalendarAppointmentSearchController => {
    let destroyed = false;
    let pendingAppointmentId: string | null = null;
    let waitingForViewChange = false;
    let viewEventsLoaded = true;
    let highlightedElement: HTMLElement | null = null;
    let highlightTimeout: number | null = null;
    let pendingEventsCheck: number | null = null;
    let pendingFocusFrame: number | null = null;

    const isVisible = (element: HTMLElement): boolean => {
        const style = window.getComputedStyle(element);

        return style.display !== 'none'
            && style.visibility !== 'hidden'
            && element.getClientRects().length > 0;
    };

    const findTarget = (eventId: string, fallback: HTMLElement): HTMLElement => {
        const matchingElements = Array.from(
            container.querySelectorAll<HTMLElement>('[data-xima-event-id]'),
        ).filter(element => (
            element.dataset.ximaEventId === eventId
            && !element.classList.contains('xima-calendar-list__multi-day-source')
        ));

        return matchingElements.find(isVisible)
            ?? matchingElements[0]
            ?? fallback;
    };

    const focusMountedPendingAppointment = (): void => {
        if (destroyed || pendingAppointmentId === null || waitingForViewChange || !viewEventsLoaded) {
            return;
        }

        const matchingElements = Array.from(
            container.querySelectorAll<HTMLElement>('[data-xima-event-id]'),
        ).filter(candidate => candidate.dataset.ximaEventId === pendingAppointmentId);
        const listView = calendar.getView().type.startsWith('list');
        const element = matchingElements.find(candidate => (
            !candidate.classList.contains('xima-calendar-list__multi-day-source')
            && isVisible(candidate)
        )) ?? (listView ? null : matchingElements.find(isVisible));
        const event = calendar.getEventById(pendingAppointmentId);

        if (element && event) {
            focusPendingAppointment(event, element);
        }
    };

    const schedulePendingAppointmentFocus = (): void => {
        if (pendingFocusFrame !== null) {
            window.cancelAnimationFrame(pendingFocusFrame);
        }

        pendingFocusFrame = window.requestAnimationFrame(() => {
            pendingFocusFrame = window.requestAnimationFrame(() => {
                pendingFocusFrame = null;
                focusMountedPendingAppointment();
            });
        });
    };

    const isDateInCurrentView = (date: Date): boolean => {
        const view = calendar.getView();

        return date >= view.currentStart && date < view.currentEnd;
    };

    const isValidDate = (date: Date | null): date is Date => (
        date !== null && !Number.isNaN(date.getTime())
    );

    const openMorePopup = (event: CalendarEventData): boolean => {
        if (calendar.getView().type !== 'dayGridMonth' || !event.start) {
            return false;
        }

        if (container.querySelector('.ec-popup')) {
            return true;
        }

        const eventStart = new Date(event.start);
        if (Number.isNaN(eventStart.getTime())) {
            return false;
        }

        const day = Array.from(container.querySelectorAll<HTMLElement>('.ec-day'))
            .find(dayElement => dayElement.querySelector(
                `time[datetime="${formatLocalCalendarDate(eventStart)}"]`,
            ));
        const moreLink = day?.querySelector<HTMLElement>('[aria-haspopup="dialog"]');
        if (!moreLink) {
            return false;
        }

        moreLink.click();
        return true;
    };

    const scrollTarget = (element: HTMLElement): void => {
        const viewType = calendar.getView().type;

        if (viewType === 'timeGridWeek') {
            const scrollContainer = container.querySelector<HTMLElement>('.ec-time-grid .ec-main');
            if (scrollContainer?.contains(element)) {
                const eventTop = element.getBoundingClientRect().top
                    - scrollContainer.getBoundingClientRect().top
                    + scrollContainer.scrollTop;
                const slot = scrollContainer.querySelector<HTMLElement>('.ec-slot');
                const slotHeight = slot?.getBoundingClientRect().height
                    ?? Number.parseFloat(getComputedStyle(scrollContainer).getPropertyValue('--ec-slot-height'));
                const leadHeight = Number.isFinite(slotHeight)
                    ? slotHeight * (30 / timeSlotMinutes)
                    : 0;

                scrollContainer.scrollTo({
                    top: Math.max(0, eventTop - leadHeight),
                    behavior: 'smooth',
                });
                return;
            }
        }

        if (viewType.startsWith('list')) {
            const scrollContainer = container.querySelector<HTMLElement>('.ec-list.ec-main');
            if (scrollContainer?.contains(element)) {
                window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
                    if (!scrollContainer.contains(element)) {
                        return;
                    }

                    const dayHeadHeight = element.closest('.ec-day')
                        ?.querySelector<HTMLElement>('.ec-day-head')?.offsetHeight ?? 0;
                    const targetTop = element.getBoundingClientRect().top
                        - scrollContainer.getBoundingClientRect().top
                        + scrollContainer.scrollTop;

                    scrollContainer.scrollTo({
                        top: Math.max(0, targetTop - dayHeadHeight - 4),
                        behavior: 'smooth',
                    });
                }));
                return;
            }
        }

        element.scrollIntoView({behavior: 'smooth', block: 'center', inline: 'nearest'});
    };

    const highlightTarget = (element: HTMLElement): void => {
        highlightedElement?.classList.remove(SEARCH_TARGET_CLASS);
        element.classList.add(SEARCH_TARGET_CLASS);
        highlightedElement = element;
        scrollTarget(element);

        if (highlightTimeout !== null) {
            window.clearTimeout(highlightTimeout);
        }
        highlightTimeout = window.setTimeout(() => {
            element.classList.remove(SEARCH_TARGET_CLASS);
            if (highlightedElement === element) {
                highlightedElement = null;
            }
            highlightTimeout = null;
        }, SEARCH_HIGHLIGHT_DURATION);
    };

    const focusPendingAppointment = (
        event: CalendarEventData,
        element: HTMLElement,
        retry = 0,
    ): void => {
        if (
            destroyed
            || pendingAppointmentId === null
            || event.id === undefined
            || String(event.id) !== pendingAppointmentId
        ) {
            return;
        }

        if (calendar.getView().type === 'dayGridMonth' && retry < 2) {
            window.requestAnimationFrame(() => {
                focusPendingAppointment(event, element, retry + 1);
            });
            return;
        }

        const target = findTarget(String(event.id), element);
        if (!isVisible(target)) {
            openMorePopup(event);
            if (retry < SEARCH_RETRY_LIMIT) {
                window.requestAnimationFrame(() => {
                    focusPendingAppointment(event, element, retry + 1);
                });
                return;
            }

            pendingAppointmentId = null;
            return;
        }

        pendingAppointmentId = null;
        highlightTarget(target);
    };

    const handleSelection = (event: Event): void => {
        const selection = (event as CustomEvent<CalendarAppointmentSearchSelection>).detail;
        if (!selection || selection.id === undefined) {
            return;
        }

        pendingAppointmentId = String(selection.id);
        const start = selection.start instanceof Date
            ? selection.start
            : selection.start ? new Date(selection.start) : null;
        const listView = calendar.getView().type.startsWith('list');
        const waitsForViewChange = isValidDate(start) && !isDateInCurrentView(start);
        waitingForViewChange = waitsForViewChange;
        if (waitsForViewChange) {
            viewEventsLoaded = false;
        }

        if (start && !Number.isNaN(start.getTime())) {
            if (listView) {
                listScrollController.scrollToDate(start);
            }
            calendar.gotoDate(start);
        }

        if (waitsForViewChange) {
            return;
        }

        if (listView) {
            schedulePendingAppointmentFocus();
            return;
        }

        const element = Array.from(
            container.querySelectorAll<HTMLElement>('[data-xima-event-id]'),
        ).find(candidate => candidate.dataset.ximaEventId === pendingAppointmentId);
        const calendarEvent = calendar.getEventById(String(selection.id));

        if (element && calendarEvent) {
            focusPendingAppointment(calendarEvent, element);
        }
    };

    const checkPendingAppointment = (events: CalendarEventData[]): void => {
        viewEventsLoaded = true;
        if (pendingEventsCheck !== null) {
            window.cancelAnimationFrame(pendingEventsCheck);
        }

        schedulePendingAppointmentFocus();

        pendingEventsCheck = window.requestAnimationFrame(() => {
            pendingEventsCheck = window.requestAnimationFrame(() => {
                pendingEventsCheck = null;
                if (
                    pendingAppointmentId !== null
                    && !waitingForViewChange
                    && !events.some(event => String(event.id) === pendingAppointmentId)
                ) {
                    pendingAppointmentId = null;
                }
            });
        });
    };

    return {
        datesSet: (): void => {
            if (!waitingForViewChange) {
                return;
            }

            waitingForViewChange = false;
            viewEventsLoaded = false;
            schedulePendingAppointmentFocus();
        },
        eventDidMount: (event, element): void => {
            if (waitingForViewChange) {
                return;
            }

            focusPendingAppointment(event, element);
        },
        eventsLoaded: checkPendingAppointment,
        handleSelection,
        destroy: (): void => {
            destroyed = true;
            pendingAppointmentId = null;
            waitingForViewChange = false;
            if (highlightTimeout !== null) {
                window.clearTimeout(highlightTimeout);
                highlightTimeout = null;
            }
            if (pendingEventsCheck !== null) {
                window.cancelAnimationFrame(pendingEventsCheck);
                pendingEventsCheck = null;
            }
            if (pendingFocusFrame !== null) {
                window.cancelAnimationFrame(pendingFocusFrame);
                pendingFocusFrame = null;
            }
            highlightedElement?.classList.remove(SEARCH_TARGET_CLASS);
            highlightedElement = null;
        },
    };
};
