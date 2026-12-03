import {createCalendar, DayGrid, destroyCalendar, Interaction, List, TimeGrid} from '@event-calendar/core';
import AjaxRequest from '@typo3/core/ajax/ajax-request.js';
import DocumentService from '@typo3/core/document-service.js';
import Notification from '@typo3/backend/notification.js';
import {createCalendarCreationController} from './Event/calendar-event-creation';
import {createCalendarDetailsController} from './Event/calendar-details';
import {createCalendarEventSource} from './Data/calendar-event-source';
import {createCalendarInteractionController} from './Interaction/calendar-interaction';
import {createCalendarAppointmentSearchController} from './Interaction/calendar-appointment-search';
import {createCalendarListScrollController} from './Interaction/calendar-list-scroll-controller';
import {createCalendarListNavigation, type CalendarListNavigation} from './Interaction/calendar-list-navigation';
import {readCalendarConfig, type Typo3TopWindow} from './Configuration/calendar-runtime-config';
import type {
    CalendarFilterConfiguration,
    CalendarFilterSelection,
} from './Filter/calendar-filter-state';
import {createCalendarFilterSync} from './Filter/calendar-filter-sync';
import {createCalendarMiniCalendarSync} from './Filter/Services/calendar-mini-calendar-sync';

import type {CalendarEventData} from './Rendering/calendar-event-data';
import {createCalendarEventRenderer} from './Rendering/calendar-event-renderer';
import {createCalendarEventTooltip} from './Rendering/calendar-event-tooltip';
import {isMultiDayCalendarEvent} from './Rendering/calendar-list-layout';
import {getCalendarLanguageLabel} from './Services/calendar-language';
import {getFirstDayIndex} from './Services/calendar-week-utils';

type EventCalendarTheme = Record<string, string | string[]>;
type EventCalendarButtonText = Record<string, string>;
type CalendarFilterWindow = Window & {
    ximaCalendarFilterState?: CalendarFilterSelection;
    ximaCalendarFilterConfiguration?: CalendarFilterConfiguration;
};

const calendarCleanups = new WeakMap<HTMLElement, () => Promise<void>>();

DocumentService.ready().then(async () => {
    const container = document.getElementById('xima-calendar-mount');
    if (!container) {
        return;
    }

    await calendarCleanups.get(container)?.();

    const calendarConfig = readCalendarConfig(container);
    if (!calendarConfig) {
        Notification.error(
            getCalendarLanguageLabel('calendar.configurationError.title'),
            getCalendarLanguageLabel('calendar.configurationError.message'),
        );
        return;
    }

    // Every creation type writes an appointment, so without that permission click and drag would
    // only open a dialog that can't save.
    const enableDragNewEvent = calendarConfig.enableDragNewEvent && calendarConfig.canCreateAppointment;
    const enableClickNewEvent = calendarConfig.enableClickNewEvent && calendarConfig.canCreateAppointment;
    const timeSlotDuration = `00:${String(calendarConfig.timeSlotMinutes).padStart(2, '0')}:00`;
    const typo3Top = window.top as unknown as Typo3TopWindow;
    const filterWindow = window.top as unknown as CalendarFilterWindow;
    const initialFilters: CalendarFilterSelection = filterWindow.ximaCalendarFilterState ?? {
        filters: {},
    };
    const initialFilterConfiguration: CalendarFilterConfiguration =
        filterWindow.ximaCalendarFilterConfiguration ?? {};

    let currentEvents: CalendarEventData[] = [];
    let appointmentSearch: ReturnType<typeof createCalendarAppointmentSearchController> | null = null;
    let destroyed = false;
    let refetchEvents = (): void => undefined;
    let publishMainCalendarDate = (): void => undefined;
    const filterSync = createCalendarFilterSync({
        filterWindow,
        initialSelection: initialFilters,
        initialConfiguration: initialFilterConfiguration,
        refetchEvents: () => refetchEvents(),
    });

    const eventRenderer = createCalendarEventRenderer({
        filterColors: calendarConfig.filterColors,
        appearanceSource: calendarConfig.eventAppearance.appearanceSource,
        colorSource: calendarConfig.eventAppearance.colorSource,
        iconSource: calendarConfig.eventAppearance.iconSource,
        getFilterConfiguration: filterSync.getFilterConfiguration,
    });
    const eventTooltip = createCalendarEventTooltip({
        locale: calendarConfig.locale,
        getFilterConfiguration: filterSync.getFilterConfiguration,
        tooltipOrder: calendarConfig.tooltipOrder,
    });
    const detailsController = createCalendarDetailsController(container, typo3Top);
    const listScrollController = createCalendarListScrollController(
        container,
        eventRenderer,
        (event, element) => detailsController.eventClick({
            event: {
                id: event.id,
                extendedProps: event.extendedProps ?? {},
            },
            el: element,
        }),
        (event, element) => eventTooltip.attach(event, element),
    );

    const creationController = createCalendarCreationController(container, calendarConfig);
    let listNavigation: CalendarListNavigation | null = null;
    let currentView = calendarConfig.initialView;
    const persistCalendarView = (view: string): void => {
        if (view === currentView) {
            return;
        }

        currentView = view as typeof currentView;
        void new AjaxRequest(calendarConfig.viewStateUrl)
            .post({view})
            .then(response => response.resolve())
            .catch(error => console.error('Calendar view could not be saved', error));
    };

    const withNavigationLabels = (unit: 'Month' | 'Week') => (
        (buttonText: EventCalendarButtonText): EventCalendarButtonText => ({
            ...buttonText,
            prev: getCalendarLanguageLabel(`calendar.previous${unit}`),
            next: getCalendarLanguageLabel(`calendar.next${unit}`),
        })
    );

    const ec = createCalendar(
        container,
        [DayGrid, TimeGrid, List, Interaction],
        {
            locale: calendarConfig.locale,
            noEventsContent: getCalendarLanguageLabel('calendar.noEvents'),
            eventGap: 3,
            height: '100%',
            nowIndicator: true,
            selectable: enableDragNewEvent,
            // Moving or resizing an appointment is not saved, so the calendar must not offer it.
            eventStartEditable: false,
            eventDurationEditable: false,
            dayMaxEvents: true,
            moreLinkContent: ({num}: {num: number}) => (
                `+${num} ${getCalendarLanguageLabel('calendar.more')}`
            ),
            view: calendarConfig.initialView,
            firstDay: getFirstDayIndex(calendarConfig.firstDay),
            views: {
                dayGridMonth: {
                    buttonText: withNavigationLabels('Month'),
                },
                listMonth: {
                    buttonText: withNavigationLabels('Month'),
                },
                timeGridWeek: {
                    buttonText: withNavigationLabels('Week'),
                    scrollTime: calendarConfig.scrollStartTime,
                    slotMinTime: '00:00:00',
                    slotMaxTime: '24:00:00',
                    slotDuration: timeSlotDuration,
                    slotLabelInterval: '01:00:00',
                    snapDuration: timeSlotDuration,
                    slotEventOverlap: false,
                },
            },
            theme: (theme: EventCalendarTheme) => ({
                ...theme,
                button: 'btn btn-default',
                buttonGroup: 'btn-group',
                active: 'active',
            }),
            buttonText: (buttonText: EventCalendarButtonText) => ({
                ...buttonText,
                dayGridMonth: getCalendarLanguageLabel('calendar.month'),
                timeGridWeek: getCalendarLanguageLabel('calendar.week'),
                listMonth: getCalendarLanguageLabel('calendar.list'),
                today: getCalendarLanguageLabel('calendar.today'),
            }),
            headerToolbar: {
                start: 'prev next today',
                center: 'title',
                end: 'dayGridMonth,timeGridWeek,listMonth',
            },
            datesSet: ({view}: {view: {type: string; currentStart: Date}}) => {
                detailsController.datesSet();
                persistCalendarView(view.type);
                listScrollController.viewChanged(view);
                appointmentSearch?.datesSet();
                listNavigation?.viewChanged(view.type, view.currentStart);
                publishMainCalendarDate();
            },
            select: enableDragNewEvent ? creationController.select : undefined,
            dateClick: enableClickNewEvent ? creationController.dateClick : undefined,
            eventSources: [createCalendarEventSource({
                ajaxUrl: calendarConfig.ajaxUrl,
                getActiveFilters: filterSync.getActiveFilters,
                renderer: eventRenderer,
                onEventsLoaded: (events) => {
                    currentEvents = events;
                    listScrollController.eventsLoaded(events);
                    appointmentSearch?.eventsLoaded(events);
                },
            })],
            eventClassNames: ({event}: {event: CalendarEventData}) => [
                ...eventRenderer.getClassNames(event),
                ...(isMultiDayCalendarEvent(event)
                    ? ['xima-calendar-list__multi-day-source']
                    : []),
            ],
            eventDidMount: ({event, el}: {
                event: CalendarEventData;
                el: HTMLElement;
            }) => {
                if (event.id !== undefined) {
                    el.dataset.ximaEventId = String(event.id);
                }
                eventRenderer.didMount(event, el, currentEvents);
                eventTooltip.attach(event, el);
                appointmentSearch?.eventDidMount(event, el);
            },
            eventClick: detailsController.eventClick,
        },
    );

    const appointmentSearchController = createCalendarAppointmentSearchController({
        calendar: ec,
        container,
        listScrollController,
        timeSlotMinutes: calendarConfig.timeSlotMinutes,
    });
    appointmentSearch = appointmentSearchController;

    filterWindow.addEventListener(
        'xima-calendar-appointment-search-select',
        appointmentSearchController.handleSelection,
    );

    listNavigation = createCalendarListNavigation(
        container,
        {
            previous: getCalendarLanguageLabel('calendar.previousMonth'),
            next: getCalendarLanguageLabel('calendar.nextMonth'),
        },
        calendarConfig.locale,
        () => ec.prev(),
        () => ec.next(),
    );
    listNavigation.viewChanged(ec.getView().type, ec.getView().currentStart);

    refetchEvents = () => ec.refetchEvents();
    const miniCalendarSync = createCalendarMiniCalendarSync(ec, filterWindow, {
        scrollListToDate: listScrollController.scrollToDate,
    });
    publishMainCalendarDate = miniCalendarSync.publish;
    filterSync.start();

    const interactionController = createCalendarInteractionController(container, ec, creationController, {
        enableDragNewEvent,
    });
    creationController.setClearCalendarSelection(() => ec.unselect());

    const openCreationFromButton = (event: MouseEvent): void => {
        const button = (event.target as Element | null)?.closest<HTMLElement>('[data-xima-calendar-new]');
        const type = button?.dataset.ximaCalendarNew;
        if (type !== 'event' && type !== 'event-appointment') {
            return;
        }
        event.preventDefault();
        creationController.openForType(type);
    };
    document.addEventListener('click', openCreationFromButton);

    const cleanup = async (): Promise<void> => {
        if (destroyed) {
            return;
        }

        destroyed = true;
        document.removeEventListener('click', openCreationFromButton);
        filterWindow.removeEventListener(
            'xima-calendar-appointment-search-select',
            appointmentSearchController.handleSelection,
        );
        appointmentSearchController.destroy();
        appointmentSearch = null;
        miniCalendarSync.destroy();
        filterSync.destroy();
        interactionController.destroy();
        eventTooltip.destroy();
        listScrollController.destroy();
        listNavigation?.destroy();
        listNavigation = null;
        calendarCleanups.delete(container);
        await destroyCalendar(ec);
    };

    calendarCleanups.set(container, cleanup);
});
