# Changelog

All notable changes to this extension are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); this extension follows
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [3.1.0] - 2026-12-08

### Added

- **Appointment search in the calendar module** (#114). The filter toolbar gets a search field
  that suggests appointments whose own or event title matches, narrowed by the active sidebar
  filters but not by the visible date range: upcoming ones first, then past ones newest first,
  at most 50. Picking a suggestion moves the current view to the appointment and highlights it;
  in month view, it opens the *+x more* popup first if the appointment is hidden there.

### Fixed

- **Widgets "Upcoming appointments" and "Soon needed requirements" include unrestricted record
  types.** Events of a type listed in `restrictions.unrestrictedRecordTypes` that has no status
  field never become live, so both widgets left them out. They now count as published; listed
  types that keep the status field still need *Live*. Appointments of a listed type show up
  whatever their event's status. Both data providers take the new
  `UnrestrictedRecordTypesService` as third constructor argument; code that instantiates them
  directly must pass it. `EventWorkflowPolicy` takes the service instead of
  `ExtensionConfiguration` as well.

## [3.0.0] - 2026-11-30

### Breaking changes / Upgrade

- **Database compare.** The appointment `type` column is now defined as
  `varchar(255) default 'inPerson' not null`. Run *Admin Tools → Maintenance → Analyze Database
  Structure* after the update. `EventAppointment::$type` is stored as a string now; `getType()`
  and `setType()` keep returning and taking `EventAppointmentType`.
- **Event workflow enforced server-side.** Editors without `publish_live_events` lose actions
  that the backend UI hid but DataHandler and the status endpoint accepted: they change the
  status of their own events only (draft and review), cannot change live events apart from
  their appointments, cannot set `owner_be_user`, and cannot write events hidden from them.
  Copies always start as *Draft* owned by the copying user, for publishers too. Inform these
  editors before the update; publishing, unpublishing, rejecting and reassigning stay with
  publishers. Details under *Fixed* below and in
  [Access Control](Documentation/AccessControl.md#event-workflow).
- **Frontend API collections are live-only.** On a site with `tca_api.apiPrefix`, collection
  requests return `LIVE` events and their appointments only, even with a backend session, and
  leave out exempted record types. If an internal client relies on the preview in collections,
  list its resources in the site setting `xima_typo3_calendar.internalApiResources`
  (comma-separated, e.g. `appointments`). See
  [Access Control](Documentation/AccessControl.md#frontend-api-visibility).
- **`xtc:backend.canPublishLiveEvents()` removed.** Replace it with
  `{xtc:backend.eventStatusItems(event: row)}`. It takes the raw event row and returns the
  current status plus every status the user may set; a single item means no transition is
  allowed. See [Extending](Documentation/Extending.md#fluid-viewhelpers).
- **Calendar feed `end` is exclusive.** Both feeds (backend module and `type=1778227923`) end
  all-day appointments at midnight after their last day, and `extendedProps.recordType` is the
  event's record type, no longer the appointment's. Adjust consumers that derive the last day
  from `end` or read the appointment's record type from `recordType`. See
  [Calendar Feed](Documentation/CalendarFeed.md).
- **Module CSS moved** from `Resources/Public/JavaScript/calendar.css` to
  `Resources/Public/Css/calendar.css`. Update direct includes of the old file.
- **Event Calendar v5 in the calendar module.** Its DOM is CSS Grid based; selectors of the old
  version such as `.ec-days` are gone. Rework custom styles of the backend module, see
  [Calendar Module → Styling the module](Documentation/BackendModule.md#styling-the-module).
- **Event title is required** in the record form. Existing events without a title can only be
  saved once a title is entered. Find them with
  `SELECT uid, pid FROM tx_ximatypo3calendar_domain_model_event WHERE title = '' AND deleted = 0;`

### Added

- **Calendar module as a planning surface.** The *Calendar* backend module fills the viewport
  and gets a filter sidebar as navigation component: a mini calendar, a category tree, status
  and record type. Appointments are coloured by category (fixed colours via `filterColors`),
  styled by status, marked when canceled, and carry the record type's icon; the sidebar doubles
  as legend for the tree that `eventAppearance.colorSource` points to, with parent categories
  that have no events of their own in grey. The mini calendar follows the month, week and list
  views; the list view has previous/next month navigation. View, filters and sidebar sections
  are remembered per backend user. See [Calendar Module](Documentation/BackendModule.md).
- **Opening an appointment from the calendar.** Clicking an appointment in the calendar module
  opens its event on the *Appointments* tab with only that appointment expanded.
- **Creating records from the calendar.** Click or drag over days or time slots, or use the new
  *New Event* / *New Event Appointment* buttons, pick the calendar and the dates, and the native
  record form opens prefilled. Nothing is stored until the editor saves. The record lands on the
  page of the chosen calendar. Only calendars and record types the editor may write to are
  offered (web mounts, page and table permissions, page TSconfig and `authMode` of the record
  type); without any, the module offers no creation. See
  [Access Control](Documentation/AccessControl.md#creating-records-in-the-calendar-module).
- **Page TSconfig for the calendar module** under `mod.tx_ximatypo3calendar`: `filterOrder`,
  `tooltipOrder`, `calendar.firstDay`, `weekViewGrid` (`timeSlotMinutes`, `scrollStartTime`),
  `eventAppearance` (`iconSource`, `appearanceSource`, `colorSource`), `filterColors` and `newEvent`
  (`interaction.enableClick|enableDrag`, `defaults.startTime|endTime|allDay|recordType`). See
  [Calendar Module → Page TSconfig](Documentation/BackendModule.md#page-tsconfig).
- **Choosing the event of a new appointment in the creation modal.** A search field finds events
  by title and shows the date range of their appointments; the chosen event is prefilled in the
  form. `ModifyEventSearchResultsEvent` lets other extensions add details to the results. See
  [Calendar Module](Documentation/BackendModule.md#creating-events-and-appointments).
- **PSR-14 events for calendar module filters:** `ConfigureCalendarFilterEvent`,
  `BuildCalendarEntriesQueryEvent`, `ApplyCalendarFilterEvent` and
  `CalendarEntrySerializationEvent`. The shipped filters are built on them, so other extensions
  can add their own. `EntryRepository::getBackendCalendarEntries()` takes the selected filters as
  a new, optional last argument. See
  [Extending → Calendar module filters](Documentation/Extending.md#calendar-module-filters).
- The calendar feed entries carry `extendedProps.filterValues`, see
  [Calendar Feed](Documentation/CalendarFeed.md).

### Changed

- **Appointments of live events are managed independently of the event.** Editors without
  `publish_live_events` can create, edit and delete the appointments of every event they can
  see, including live ones (inline in the event form, in the appointment form and in the
  calendar module), so the dates of running events stay current without a publisher. The rest
  of the live event stays read-only; saving its read-only form passes as long as only the
  appointments change, and changed dates or cancellations are marked as modified
  (`modified_date`, `modified_fields`). Subscribers of live-edit notifications receive
  `EventLiveNotification` for these changes: one mail per event and save, listing every
  changed field and appointment change together. See
  [Access Control](Documentation/AccessControl.md#appointments) and
  [Notifications](Documentation/Notifications.md#transitions).
- **Frontend API collections are live-only.** On a site with `tca_api.apiPrefix`, API
  collection requests now return `LIVE` events (and their appointments) only, even with a
  backend session, and no longer include
  [exempted record types](Documentation/AccessControl.md#exempting-record-types). Single API
  items and regular pages keep the backend preview. Resources listed in the new site setting
  `xima_typo3_calendar.internalApiResources` keep the preview rules for their collections too;
  anonymous requests never see draft, review or rejected events. See
  [Access Control](Documentation/AccessControl.md#frontend-api-visibility).
- **Event Calendar v5 in the calendar module.** The module now uses `@event-calendar/core` v5
  (`createCalendar()`, bundled `DayGrid`, `TimeGrid`, `List` and `Interaction` plugins).
- **Calendar feed.** Both feeds (backend module and `type=1778227923`) now send an exclusive
  `end`: all-day appointments end at midnight after their last day instead of
  `start + 30 minutes` or the stored end. `extendedProps.recordType` is the record type of the
  event, no longer the appointment's. See [Calendar Feed](Documentation/CalendarFeed.md).
- **CSS path.** The module CSS moved from `Resources/Public/JavaScript/calendar.css` to
  `Resources/Public/Css/calendar.css`.
- **Event title is required** in the record form.
- `CalendarApi` (the `type=1778227923` feed) dispatches `BuildCalendarEntriesQueryEvent`,
  `ApplyCalendarFilterEvent` and `CalendarEntrySerializationEvent` too, so listeners for the
  calendar module filters also shape that feed.
- The calendar module's controls, notifications, tooltip and filter sidebar take their labels
  from `locallang_mod_calendar.xlf` instead of hardcoded English/German strings, so every
  backend language with a translation is supported. The canceled marker in event titles is
  derived from the localized *Canceled* label.
- The module assets ship as the minified production build; source maps are no longer shipped.
- Documented that deleting an event storage page follows TYPO3's page and table permissions,
  not the event workflow, and deletes live events with it (except `editlock` events for
  non-admins). See
  [Access Control](Documentation/AccessControl.md#page-operations).
- Security issues are reported to the TYPO3 Security Team, see [SECURITY](SECURITY.md).

### Fixed

- **Security: the event workflow permissions are enforced server-side** (#100). Until now only
  the backend UI hid options; the status modal endpoint and any DataHandler write (record form,
  list module, clipboard, import) let editors without `publish_live_events` publish, unpublish,
  reject, edit, hide, delete, copy or take over events, including events hidden from them by the
  event restriction. `Service\EventWorkflowPolicy` now decides for every surface, and
  `Hooks\EventWorkflowGuardHook` drops refused DataHandler writes and logs them to the
  DataHandler error log. Upgrade notes for editors without `publish_live_events`:
  - They change the status of their own events only, between draft and review (and from
    rejected back), so nobody moves a colleague's work through the workflow. Publishing,
    unpublishing and rejecting are publisher decisions; editors ask a publisher instead.
  - Live events are read-only for them through every record operation, including their file
    references, so published content cannot change unreviewed. They copy the event (the copy is
    their draft) or ask a publisher. Deleting the storage page follows TYPO3's page permissions
    instead.
  - They can no longer assign `owner_be_user` on create or change it later, so ownership cannot
    be shifted by hand; publishers reassign events.
  - Events and appointments hidden from them can no longer be written or deleted.
  - Copies of events now always start as a *Draft* owned by the copying user, for publishers
    too, so copying never publishes an unreviewed duplicate under someone else's name.
  - The status modal and the status select only offer the allowed targets; the badge is
    read-only when there is none. The status endpoint answers 403 for refused transitions and
    for events the user cannot see.
  See [Access Control](Documentation/AccessControl.md#event-workflow).
- The DataHandler hooks no longer carry per-save state into later DataHandler runs of the same
  process (CLI commands, imports, scheduler tasks) (#109). One event status change no longer
  disables live-edit tracking for every later save, and a record that core skipped no longer
  stays read-only, even for admins.
- Frontend plugins failed on appointments with an empty `type` (rows written by SQL, imports or
  QueryBuilder). Empty or unknown values are read as *In person*, and the column defaults to
  `inPerson`.
- The frontend detail view printed a hardcoded English *Canceled* for canceled appointments; the
  label is translated now.

### Removed

- `ViewHelpers\Backend\CanPublishLiveEventsViewHelper` (`xtc:backend.canPublishLiveEvents()`).
  The publish permission alone no longer tells which statuses a user may set on an event; use
  `xtc:backend.eventStatusItems(event: …)` instead, see
  [Extending](Documentation/Extending.md#fluid-viewhelpers).

## [2.6.2] - 2026-10-13 and earlier

Changes from 2.0.0 to 2.6.2, collected before this changelog was split per release.

### Added

- **Dashboard preset.** A *Calendar* preset with all calendar widgets, selectable when adding
  a dashboard and assignable to new users via `options.dashboard.dashboardPresetsForNewUsers`.
- **Calendar export.** Appointments and whole events can be taken into a visitor's own
  calendar as an RFC 5545 `.ics` download; Google and Outlook deep links accompany it wherever
  the export covers a single appointment, since those services compose one entry. New
  `.ics` routes on the event detail plugin, a `CalendarExportService` returning the links as
  data, and an `exportLinks` ViewHelper — so a Fluid site and an API-driven frontend both get
  them without reimplementing date handling. See [Calendar Export](Documentation/Ics.md).
- **Location tree.** Locations get a *Parent location* field, picked from a tree in the
  backend form, so venues can be nested (city → building → room). `Location::getParent()`
  exposes it to Extbase.
- Test suite: 75 unit and 147 functional tests, with coverage reporting to Codecov.
- Documentation set — [Access Control](Documentation/AccessControl.md),
  [Notifications](Documentation/Notifications.md), [Calendar Feed](Documentation/CalendarFeed.md),
  [Extending](Documentation/Extending.md) — and a [CONTRIBUTING](CONTRIBUTING.md) guide covering
  local setup, tests, static analysis, and the asset build.

### Changed

- The event `status` column is nullable and defaults to `NULL`, so a custom record type that
  does not show the status field stores no status. New events of a record type that shows it
  still start as *Draft*. Existing rows keep their value; set it to `NULL` in the consuming
  project for record types without a status. See
  [Extending](Documentation/Extending.md#custom-event-record-types).

### Fixed

- Appointments written through DataHandler in a **frontend** request (e.g. by an API creating
  events for website users) were stored with `event = 0` (#52). Sorting the inline children by
  `start_date` re-reads them through the enforced entry restriction, which hides an appointment
  that has no event yet. The event and entry restrictions now stand aside while DataHandler
  processes a write; who may write is left to DataHandler's own permission checks.
- Backend users viewing an event or appointment in the **frontend** were answered with a 404
  whenever the event was not `LIVE`. The frontend branch of the restrictions only ever knew about
  frontend users, so neither the `view_all_events` permission nor event ownership via
  `owner_be_user` counted there. The backend session is now honoured in the frontend as well, so
  editors can preview their drafts on the website.
- The installation instructions claimed that adding the site set loads the route enhancers. Site
  sets carry TypoScript and settings, not routing; the enhancers have to be imported into the
  site's `config.yaml` explicitly.
- Documentation corrections against source: the requirements feature flag is the extension
  configuration key `features.requirementsManagement`, not the unused
  `SYS.features.ximaTypo3Calendar.requirementsManagement` global; route-enhancer variables are
  underscored and four routes are configured, not two; registration fields live on the event, not
  the appointment.
- `Documentation/DataHandlerEvents.md` claimed `EventChangedEvent` dispatches no `updated`
  events. It does, and the workflow notifications depend on it. Deduplication is per DataHandler
  run, not request-wide.
- Restriction test isolation, and wider restriction coverage.
- The **ready-to-publish events** dashboard widget grouped by the event uid while selecting the
  appointment date from the joined table. On MySQL 5.7+ defaults (`ONLY_FULL_GROUP_BY`) the query
  threw and the widget broke; elsewhere it reported an arbitrary appointment's date. It now
  aggregates with `MIN()` and reports the earliest upcoming appointment.
- A pure hidden/unhidden toggle no longer emits a spurious `UPDATED` event carrying only
  `tstamp`. Hiding a **live** event previously mailed every backend user subscribed to live-edit
  notifications, with no changed fields to show. DataHandler-managed control fields are now
  excluded from the change diff, resolved per table from TCA `ctrl`.

### Removed

- `EventRepository::findPublished()` and `findLatest()`, which matched a non-existent `type`
  field and had no callers, together with the unreachable `Event/Latest.html` template — no
  controller action could render it.
