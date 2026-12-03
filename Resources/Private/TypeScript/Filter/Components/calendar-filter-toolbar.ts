import {html, LitElement, nothing} from 'lit';
import type {CalendarEventData} from '../../Rendering/calendar-event-data';
import type {
  CalendarAppointmentSearchSelection,
  CalendarFilterLabels,
  CalendarFilterSelection,
} from '../calendar-filter-state';

type CalendarFilterWindow = Window & {
  ximaCalendarFilterState?: CalendarFilterSelection;
};

const getPlainText = (value: CalendarEventData['title']): string => {
  if (typeof value === 'string') {
    return value;
  }
  if (!value) {
    return '';
  }
  if ('domNodes' in value) {
    return value.domNodes.map(node => node.textContent ?? '').join('').trim();
  }
  if (!('html' in value)) {
    return '';
  }

  const element = document.createElement('template');
  element.innerHTML = value.html;

  return element.content.textContent?.trim() ?? '';
};

const parseAppointmentDate = (
  value: CalendarEventData['start'],
): Date | null => {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
};

const createFormatter = (
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat => {
  try {
    return new Intl.DateTimeFormat(locale.replace('_', '-').split('.')[0] || 'en', options);
  } catch {
    return new Intl.DateTimeFormat('en', options);
  }
};

const DATE_OPTIONS: Intl.DateTimeFormatOptions = {day: '2-digit', month: '2-digit', year: 'numeric'};
const TIME_OPTIONS: Intl.DateTimeFormatOptions = {hour: '2-digit', minute: '2-digit'};

const isSameCalendarDay = (left: Date, right: Date): boolean => (
  left.getFullYear() === right.getFullYear()
  && left.getMonth() === right.getMonth()
  && left.getDate() === right.getDate()
);

const formatAppointmentDate = (
  appointment: CalendarEventData,
  locale: string,
): string => {
  const start = parseAppointmentDate(appointment.start);
  if (!start) {
    return '';
  }

  const formatter = createFormatter(
    locale,
    appointment.allDay === true ? DATE_OPTIONS : {...DATE_OPTIONS, ...TIME_OPTIONS},
  );
  const startLabel = formatter.format(start);
  const end = parseAppointmentDate(appointment.end);
  if (!end) {
    return startLabel;
  }

  if (appointment.allDay === true) {
    end.setDate(end.getDate() - 1);
  }

  if (appointment.allDay !== true && isSameCalendarDay(start, end)) {
    const dateLabel = createFormatter(locale, DATE_OPTIONS).format(start);
    const timeFormatter = createFormatter(locale, TIME_OPTIONS);

    return `${dateLabel}, ${timeFormatter.format(start)} – ${timeFormatter.format(end)}`;
  }

  const endLabel = formatter.format(end);

  return startLabel === endLabel ? startLabel : `${startLabel} – ${endLabel}`;
};

export class CalendarFilterToolbar extends LitElement {
  static properties = {
    labels: {attribute: false},
    appointmentSearchUrl: {attribute: false},
    locale: {attribute: false},
  };

  public labels: CalendarFilterLabels | null = null;

  public appointmentSearchUrl = '';

  public locale = 'en';

  private appointments: CalendarEventData[] = [];

  private searchTerm = '';

  private activeResultIndex = -1;

  private readonly eventBus = window.top as unknown as CalendarFilterWindow;

  private searchTimer: number | null = null;

  private searchRequestId = 0;

  private searchLoading = false;

  private static readonly SEARCH_DEBOUNCE_MS = 180;

  public disconnectedCallback(): void {
    if (this.searchTimer !== null) {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.searchRequestId++;
    super.disconnectedCallback();
  }

  public createRenderRoot(): HTMLElement {
    return this;
  }

  public render() {
    const searchLabel = this.labels?.search ?? nothing;
    const hasSearchTerm = this.searchTerm.trim() !== '';

    return html`
      <div class="tree-toolbar">
        <div class="tree-toolbar__menu">
          <div class="tree-toolbar__search">
            <label
              for="xima-calendar-filter-search"
              class="visually-hidden"
            >
              ${searchLabel}
            </label>

            <input
              id="xima-calendar-filter-search"
              type="search"
              class="form-control form-control-sm search-input"
              placeholder=${searchLabel}
              autocomplete="off"
              role="combobox"
              aria-autocomplete="list"
              aria-controls="xima-calendar-appointment-suggestions"
              aria-expanded=${hasSearchTerm && !this.searchLoading}
              aria-activedescendant=${this.activeResultIndex >= 0
                ? this.getSuggestionId(this.activeResultIndex)
                : nothing}
              .value=${this.searchTerm}
              @input=${this.handleSearchInput}
              @keydown=${this.handleSearchKeydown}
            />

            ${hasSearchTerm && !this.searchLoading ? this.renderSuggestions() : nothing}
          </div>
        </div>
      </div>
    `;
  }

  private renderSuggestions(): unknown {
    const results = this.getSearchResults();

    return html`
      <div
        id="xima-calendar-appointment-suggestions"
        class="tree-toolbar__suggestions"
        role="listbox"
      >
        ${results.length > 0
          ? results.map((appointment, index) => this.renderSuggestion(appointment, index))
          : html`
            <div class="tree-toolbar__suggestions-empty">
              ${this.labels?.searchNoResults ?? nothing}
            </div>
          `}
      </div>
    `;
  }

  private getSearchResults(): CalendarEventData[] {
    if (!this.searchTerm.trim()) {
      return [];
    }

    return this.appointments;
  }

  private renderSuggestion(
    appointment: CalendarEventData,
    index: number,
  ): unknown {
    const title = getPlainText(appointment.title) || (this.labels?.searchUntitled ?? '');
    const date = formatAppointmentDate(appointment, this.locale);
    const isPast = this.isPastAppointment(appointment);

    return html`
      <button
        type="button"
        id=${this.getSuggestionId(index)}
        class=${isPast
          ? 'tree-toolbar__suggestion tree-toolbar__suggestion--past'
          : 'tree-toolbar__suggestion'}
        role="option"
        aria-selected=${index === this.activeResultIndex}
        @mousedown=${(event: MouseEvent) => event.preventDefault()}
        @click=${() => this.selectAppointment(appointment)}
      >
        <span class="tree-toolbar__suggestion-title">${title}</span>
        ${date
          ? html`<span class="tree-toolbar__suggestion-date">${date}</span>`
          : nothing}
      </button>
    `;
  }

  private getSuggestionId(index: number): string {
    return `xima-calendar-appointment-suggestion-${index}`;
  }

  private handleSearchInput = (event: Event): void => {
    this.searchTerm = (event.target as HTMLInputElement).value;
    this.activeResultIndex = -1;
    this.appointments = [];
    this.scheduleSearch();
  };

  private handleSearchKeydown = (event: KeyboardEvent): void => {
    const results = this.getSearchResults();
    if (event.key === 'Escape') {
      this.clearSearch();
      this.requestUpdate();
      return;
    }

    if (results.length === 0) {
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      this.activeResultIndex = (this.activeResultIndex + direction + results.length) % results.length;
      this.requestUpdate();
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      this.selectAppointment(results[this.activeResultIndex] ?? results[0]);
    }
  };

  private selectAppointment(appointment: CalendarEventData): void {
    if (appointment.id === undefined) {
      return;
    }

    const selection: CalendarAppointmentSearchSelection = {
      id: appointment.id,
      start: appointment.start,
    };

    this.eventBus.dispatchEvent(new CustomEvent<CalendarAppointmentSearchSelection>(
      'xima-calendar-appointment-search-select',
      {detail: selection},
    ));
    this.clearSearch();
    this.requestUpdate();
  }

  private clearSearch(): void {
    if (this.searchTimer !== null) {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.searchTerm = '';
    this.activeResultIndex = -1;
    this.appointments = [];
    this.searchLoading = false;
    this.searchRequestId++;
  }

  private scheduleSearch(): void {
    if (this.searchTimer !== null) {
      window.clearTimeout(this.searchTimer);
    }

    const searchTerm = this.searchTerm.trim();
    if (!searchTerm) {
      this.searchLoading = false;
      this.requestUpdate();
      return;
    }

    const requestId = ++this.searchRequestId;
    this.searchLoading = true;
    this.requestUpdate();
    this.searchTimer = window.setTimeout(() => {
      this.searchTimer = null;
      void this.loadSearchResults(searchTerm, requestId);
    }, CalendarFilterToolbar.SEARCH_DEBOUNCE_MS);
  }

  private async loadSearchResults(
    searchTerm: string,
    requestId: number,
  ): Promise<void> {
    const searchUrl = this.appointmentSearchUrl;
    if (!searchUrl) {
      this.searchLoading = false;
      this.requestUpdate();
      return;
    }

    const url = new URL(searchUrl, document.location.origin);
    url.searchParams.set('q', searchTerm);
    const filters = this.eventBus.ximaCalendarFilterState?.filters;
    if (filters) {
      url.searchParams.set('filters', JSON.stringify(filters));
    }

    try {
      const response = await fetch(url, {credentials: 'same-origin'});
      if (!response.ok) {
        throw new Error('Appointment search failed');
      }

      const data = await response.json() as {results?: unknown};
      if (requestId !== this.searchRequestId) {
        return;
      }

      this.appointments = Array.isArray(data.results)
        ? data.results as CalendarEventData[]
        : [];
    } catch (error) {
      if (requestId === this.searchRequestId) {
        this.appointments = [];
        console.error('Appointment search failed', error);
      }
    } finally {
      if (requestId === this.searchRequestId) {
        this.searchLoading = false;
        this.requestUpdate();
      }
    }
  }

  private isPastAppointment(appointment: CalendarEventData): boolean {
    const end = appointment.end ?? appointment.start;
    if (!end) {
      return false;
    }

    const endDate = end instanceof Date ? end : new Date(end);

    return !Number.isNaN(endDate.getTime()) && endDate.getTime() < Date.now();
  }
}

customElements.define(
  'xima-calendar-filter-toolbar',
  CalendarFilterToolbar
);
