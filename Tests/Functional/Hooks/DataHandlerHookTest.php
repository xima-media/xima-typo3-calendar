<?php

declare(strict_types=1);

namespace Xima\XimaTypo3Calendar\Tests\Functional\Hooks;

use PHPUnit\Framework\Attributes\Test;
use TYPO3\CMS\Core\DataHandling\DataHandler;
use TYPO3\CMS\Core\Utility\GeneralUtility;
use TYPO3\CMS\Core\Utility\StringUtility;
use Xima\XimaTypo3Calendar\Domain\Model\Enum\EventStatus;
use Xima\XimaTypo3Calendar\Tests\Functional\AbstractCalendarFunctionalTestCase;

/**
 * The `plain-event` record type comes from the calendar_test fixture extension and
 * does not show the status field. The appointment tests use the events and users of
 * Fixtures/workflow-permissions.csv.
 */
final class DataHandlerHookTest extends AbstractCalendarFunctionalTestCase
{
    private const EDITOR = 2;
    private const OWN_DRAFT = 12;
    private const FOREIGN_LIVE = 17;
    private const OWN_DRAFT_APPOINTMENT = 13;
    private const FOREIGN_LIVE_APPOINTMENT = 12;
    private const SECOND_FOREIGN_LIVE_APPOINTMENT = 15;

    protected function setUp(): void
    {
        parent::setUp();

        $this->importCSVDataSet(__DIR__ . '/../Fixtures/pages.csv');
        $this->importCSVDataSet(__DIR__ . '/../Fixtures/be_users.csv');
        $this->setUpBackendUser(1);
    }

    #[Test]
    public function aNewEventOfARecordTypeWithTheStatusFieldStartsAsDraft(): void
    {
        $uid = $this->createEvent(['record_type' => 'event']);

        self::assertSame(EventStatus::DRAFT->value, (int)$this->fetchRawRecord(self::TABLE_EVENT, $uid)['status']);
    }

    #[Test]
    public function aNewEventKeepsAnExplicitlySubmittedStatus(): void
    {
        $uid = $this->createEvent(['record_type' => 'event', 'status' => EventStatus::REVIEW->value]);

        self::assertSame(EventStatus::REVIEW->value, (int)$this->fetchRawRecord(self::TABLE_EVENT, $uid)['status']);
    }

    #[Test]
    public function aNewEventOfARecordTypeWithoutTheStatusFieldHasNoStatus(): void
    {
        $uid = $this->createEvent(['record_type' => 'plain-event']);

        self::assertNull($this->fetchRawRecord(self::TABLE_EVENT, $uid)['status']);
    }

    /**
     * The read-only form of a live event submits no status, only its appointments.
     */
    #[Test]
    public function aChangedAppointmentOfALiveEventIsRecordedForAnEditorWithoutEditRights(): void
    {
        $this->importCSVDataSet(__DIR__ . '/../Fixtures/calendar.csv');
        $this->importCSVDataSet(__DIR__ . '/../Fixtures/workflow-permissions.csv');
        $this->setUpBackendUser(self::EDITOR);

        $dataHandler = $this->process([
            self::TABLE_EVENT => [self::FOREIGN_LIVE => ['appointments' => (string)self::FOREIGN_LIVE_APPOINTMENT]],
            self::TABLE_ENTRY => [self::FOREIGN_LIVE_APPOINTMENT => ['end_date' => 1767232800]],
        ]);

        self::assertSame([], $dataHandler->errorLog);
        $appointment = $this->fetchRawRecord(self::TABLE_ENTRY, self::FOREIGN_LIVE_APPOINTMENT);
        self::assertSame(1767232800, (int)$appointment['end_date']);
        self::assertNotNull($appointment['modified_date']);
        self::assertSame(['end_date' => 1767229200], json_decode((string)$appointment['modified_fields'], true));
    }

    #[Test]
    public function allChangedAppointmentsOfALiveEventAreRecorded(): void
    {
        $this->importCSVDataSet(__DIR__ . '/../Fixtures/calendar.csv');
        $this->importCSVDataSet(__DIR__ . '/../Fixtures/workflow-permissions.csv');
        $this->importCSVDataSet(__DIR__ . '/../Fixtures/second-live-appointment.csv');

        $dataHandler = $this->process([
            self::TABLE_EVENT => [self::FOREIGN_LIVE => ['title' => 'Foreign live, renamed', 'status' => EventStatus::LIVE->value, 'appointments' => self::FOREIGN_LIVE_APPOINTMENT . ',' . self::SECOND_FOREIGN_LIVE_APPOINTMENT]],
            self::TABLE_ENTRY => [
                self::FOREIGN_LIVE_APPOINTMENT => ['end_date' => 1767232800],
                self::SECOND_FOREIGN_LIVE_APPOINTMENT => ['end_date' => 1767232800],
            ],
        ]);

        self::assertSame([], $dataHandler->errorLog);
        foreach ([self::FOREIGN_LIVE_APPOINTMENT, self::SECOND_FOREIGN_LIVE_APPOINTMENT] as $appointmentUid) {
            $appointment = $this->fetchRawRecord(self::TABLE_ENTRY, $appointmentUid);
            self::assertSame(['end_date' => 1767229200], json_decode((string)$appointment['modified_fields'], true), 'Appointment ' . $appointmentUid);
        }
    }

    /**
     * Imports and scheduler tasks run several saves in one process with the same hook instance.
     */
    #[Test]
    public function aStatusChangeDoesNotAffectALaterSave(): void
    {
        $this->importCSVDataSet(__DIR__ . '/../Fixtures/calendar.csv');
        $this->importCSVDataSet(__DIR__ . '/../Fixtures/workflow-permissions.csv');

        $this->process([self::TABLE_EVENT => [self::OWN_DRAFT => ['status' => EventStatus::REVIEW->value]]]);
        $dataHandler = $this->process([
            self::TABLE_EVENT => [self::FOREIGN_LIVE => ['appointments' => (string)self::FOREIGN_LIVE_APPOINTMENT]],
            self::TABLE_ENTRY => [self::FOREIGN_LIVE_APPOINTMENT => ['end_date' => 1767232800]],
        ]);

        self::assertSame([], $dataHandler->errorLog);
        self::assertSame(EventStatus::REVIEW->value, (int)$this->fetchRawRecord(self::TABLE_EVENT, self::OWN_DRAFT)['status']);
        self::assertSame(['end_date' => 1767229200], json_decode((string)$this->fetchRawRecord(self::TABLE_ENTRY, self::FOREIGN_LIVE_APPOINTMENT)['modified_fields'], true));
    }

    #[Test]
    public function aChangedAppointmentOfADraftEventIsNotRecorded(): void
    {
        $this->importCSVDataSet(__DIR__ . '/../Fixtures/calendar.csv');
        $this->importCSVDataSet(__DIR__ . '/../Fixtures/workflow-permissions.csv');

        $dataHandler = $this->process([
            self::TABLE_EVENT => [self::OWN_DRAFT => ['title' => 'Own draft, renamed']],
            self::TABLE_ENTRY => [self::OWN_DRAFT_APPOINTMENT => ['end_date' => 1767232800]],
        ]);

        self::assertSame([], $dataHandler->errorLog);
        self::assertNull($this->fetchRawRecord(self::TABLE_ENTRY, self::OWN_DRAFT_APPOINTMENT)['modified_date']);
    }

    /**
     * @param array<string, array<int|string, array<string, mixed>>> $dataMap
     */
    private function process(array $dataMap): DataHandler
    {
        $dataHandler = GeneralUtility::makeInstance(DataHandler::class);
        $dataHandler->start($dataMap, [], $GLOBALS['BE_USER']);
        $dataHandler->process_datamap();

        return $dataHandler;
    }

    /**
     * @param array<string, mixed> $fields
     */
    private function createEvent(array $fields): int
    {
        $newId = StringUtility::getUniqueId('NEW');
        $dataHandler = GeneralUtility::makeInstance(DataHandler::class);
        $dataHandler->start([self::TABLE_EVENT => [$newId => ['pid' => 2, 'title' => 'New event'] + $fields]], []);
        $dataHandler->process_datamap();

        self::assertSame([], $dataHandler->errorLog);

        return (int)$dataHandler->substNEWwithIDs[$newId];
    }
}
