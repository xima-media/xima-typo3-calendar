<?php

declare(strict_types=1);

namespace Xima\XimaTypo3Calendar\Hooks;

use Symfony\Component\DependencyInjection\Attribute\Autoconfigure;
use TYPO3\CMS\Core\DataHandling\DataHandler;
use TYPO3\CMS\Core\SysLog\Action\Database as SystemLogDatabaseAction;
use TYPO3\CMS\Core\SysLog\Error as SystemLogErrorClassification;
use TYPO3\CMS\Core\Utility\GeneralUtility;
use TYPO3\CMS\Core\Utility\MathUtility;
use Xima\XimaTypo3Calendar\Database\RawRecordReader;
use Xima\XimaTypo3Calendar\Domain\Model\Enum\EventStatus;
use Xima\XimaTypo3Calendar\Service\EventWorkflowPolicy;

/**
 * Enforces the EventWorkflowPolicy on every DataHandler write to events, their appointments
 * and their file references.
 *
 * Refused records and commands are dropped and logged to the DataHandler error log, the rest
 * of the datamap or cmdmap is processed as usual. Copies of events start as a draft of the
 * copying user: DataHandler copies through a nested datamap, which is rewritten while a copy
 * command runs.
 */
#[Autoconfigure(public: true)]
class EventWorkflowGuardHook
{
    private const EVENT_TABLE = 'tx_ximatypo3calendar_domain_model_event';
    private const ENTRY_TABLE = 'tx_ximatypo3calendar_domain_model_entry';
    private const FILE_REFERENCE_TABLE = 'sys_file_reference';

    private int $copyDepth = 0;

    /** @var array<string, array<int, true>> */
    private array $readOnlyRecords = [];

    public function __construct(
        private readonly EventWorkflowPolicy $policy,
        private readonly RawRecordReader $recordReader,
    ) {
    }

    /**
     * @param array<string, mixed>|null $incomingFieldArray
     */
    public function processDatamap_preProcessFieldArray(?array &$incomingFieldArray, string $table, int|string $id, DataHandler $dataHandler): void
    {
        if (!is_array($incomingFieldArray)) {
            return;
        }

        $allowed = match ($table) {
            self::EVENT_TABLE => $this->mayWriteEvent($incomingFieldArray, $id, $dataHandler),
            self::ENTRY_TABLE => $this->mayWriteAppointment($incomingFieldArray, $id, $dataHandler),
            self::FILE_REFERENCE_TABLE => $this->mayWriteFileReference($incomingFieldArray, $id, $dataHandler),
            default => true,
        };

        if (!$allowed) {
            $this->logRefusal($dataHandler, $table, $id, 'write');
            $incomingFieldArray = null;
        }
    }

    /**
     * Refuses every change to a read-only event and its file references, except the event's
     * appointments. Runs after DataHandler removed the values equal to the stored ones, so
     * resubmitting the read-only form passes while any actual change is dropped.
     *
     * @param array<string, mixed> $fieldArray
     */
    public function processDatamap_postProcessFieldArray(string $status, string $table, int|string $id, array &$fieldArray, DataHandler $dataHandler): void
    {
        if ($status !== 'update' || !isset($this->readOnlyRecords[$table][(int)$id])) {
            return;
        }
        unset($this->readOnlyRecords[$table][(int)$id]);

        $writableFields = $table === self::EVENT_TABLE ? ['appointments'] : [];
        // DataHandler adds these to every update, whether a field changed or not.
        $bookkeepingFields = array_filter([
            (string)($GLOBALS['TCA'][$table]['ctrl']['tstamp'] ?? ''),
            (string)($GLOBALS['TCA'][$table]['ctrl']['transOrigDiffSourceField'] ?? ''),
        ]);
        $refusedFields = array_diff(array_keys($fieldArray), [...$writableFields, ...$bookkeepingFields]);
        if ($refusedFields !== []) {
            $this->logRefusal($dataHandler, $table, $id, 'change ' . implode(', ', $refusedFields) . ' of');
        }

        $fieldArray = array_intersect_key($fieldArray, array_flip($writableFields)) !== []
            ? array_intersect_key($fieldArray, array_flip([...$writableFields, ...$bookkeepingFields]))
            : [];
    }

    /**
     * The hook instance is shared by every DataHandler run of the request or CLI process, and
     * DataHandler may still skip a flagged record, so its flag would never be consumed.
     */
    public function processDatamap_afterAllOperations(DataHandler $dataHandler): void
    {
        if ($dataHandler->isOuterMostInstance()) {
            $this->readOnlyRecords = [];
        }
    }

    public function processCmdmap_beforeStart(DataHandler $dataHandler): void
    {
        foreach ([self::EVENT_TABLE, self::ENTRY_TABLE, self::FILE_REFERENCE_TABLE] as $table) {
            foreach ($dataHandler->cmdmap[$table] ?? [] as $id => $commands) {
                foreach (array_keys($commands) as $command) {
                    if (!$this->mayRunCommand((string)$command, $table, (int)$id, $dataHandler)) {
                        $this->logRefusal($dataHandler, $table, $id, (string)$command);
                        unset($dataHandler->cmdmap[$table][$id][$command]);
                    }
                }
            }
        }
    }

    public function processCmdmap_preProcess(string $command, string $table, mixed $id, mixed $value, DataHandler $dataHandler, mixed $pasteUpdate): void
    {
        if ($command === 'copy') {
            $this->copyDepth++;
        }
    }

    public function processCmdmap_postProcess(string $command, string $table, mixed $id, mixed $value, DataHandler $dataHandler, mixed $pasteUpdate, mixed $pasteDatamap): void
    {
        if ($command === 'copy') {
            $this->copyDepth = max(0, $this->copyDepth - 1);
        }
    }

    /**
     * @param array<string, mixed> $incomingFieldArray
     */
    private function mayWriteEvent(array &$incomingFieldArray, int|string $id, DataHandler $dataHandler): bool
    {
        $backendUser = $dataHandler->BE_USER;

        if (!$this->normalizeSingleSelect($incomingFieldArray, 'status', $dataHandler)
            || !$this->normalizeSingleSelect($incomingFieldArray, 'owner_be_user', $dataHandler)
        ) {
            return false;
        }

        if (!MathUtility::canBeInterpretedAsInteger($id)) {
            if ($this->copyDepth > 0) {
                $incomingFieldArray['status'] = EventStatus::DRAFT->value;
                $incomingFieldArray['owner_be_user'] = (int)($backendUser->user['uid'] ?? 0);
                $incomingFieldArray['approval_date'] = null;
                return true;
            }
            $newEvent = ['uid' => $id] + $incomingFieldArray;

            return $this->policy->canTransition($backendUser, $newEvent, EventStatus::DRAFT, $this->policy->statusOf($newEvent))
                && $this->mayLinkAppointments($incomingFieldArray, (string)$id, $dataHandler)
                && $this->mayLinkFileReferences($incomingFieldArray, $dataHandler);
        }

        $event = $this->recordReader->fetch(self::EVENT_TABLE, (int)$id);
        if ($event === null) {
            return true;
        }

        if (!$this->policy->canEditEvent($backendUser, $event)) {
            if (!$this->policy->canManageAppointmentsOf($backendUser, $event)
                || !$this->mayLinkAppointments($incomingFieldArray, (string)$id, $dataHandler)
            ) {
                return false;
            }
            // The read-only form still submits the hidden values of its relation fields. They
            // would be written before DataHandler drops unchanged values, so they are ignored;
            // the remaining fields are checked once DataHandler knows which of them changed.
            $incomingFieldArray = array_diff_key($incomingFieldArray, $this->relationColumnsWrittenDirectly());
            $this->readOnlyRecords[self::EVENT_TABLE][(int)$id] = true;
            return true;
        }

        if (array_key_exists('status', $incomingFieldArray)) {
            $from = $this->policy->statusOf($event);
            $to = $this->policy->statusOf($incomingFieldArray);
            if ($from !== $to && !$this->policy->canTransition($backendUser, $event, $from, $to)) {
                return false;
            }
        }

        if (array_key_exists('owner_be_user', $incomingFieldArray)
            && (int)$incomingFieldArray['owner_be_user'] !== (int)$event['owner_be_user']
            && !$this->policy->canAssignOwner($backendUser)
        ) {
            return false;
        }

        return $this->mayLinkAppointments($incomingFieldArray, (string)$id, $dataHandler)
            && $this->mayLinkFileReferences($incomingFieldArray, $dataHandler);
    }

    /**
     * The inline relation re-parents every listed appointment, so each of them has to belong
     * to an event whose appointments the user may manage.
     *
     * @param array<string, mixed> $incomingFieldArray
     */
    private function mayLinkAppointments(array $incomingFieldArray, string $eventId, DataHandler $dataHandler): bool
    {
        if (!array_key_exists('appointments', $incomingFieldArray)) {
            return true;
        }

        foreach ($this->relationIds($incomingFieldArray['appointments']) as $appointmentId) {
            if (!MathUtility::canBeInterpretedAsInteger($appointmentId)) {
                continue;
            }
            $appointment = $this->recordReader->fetch(self::ENTRY_TABLE, (int)$appointmentId);
            $currentEventUid = (int)($appointment['event'] ?? 0);
            if ($currentEventUid > 0 && (string)$currentEventUid !== $eventId && !$this->mayManageAppointmentsOfEvent($currentEventUid, $dataHandler)) {
                return false;
            }
        }

        return true;
    }

    /**
     * Like inline appointments, file fields re-parent every listed reference, so each of them
     * has to belong to an event the user may edit.
     *
     * @param array<string, mixed> $incomingFieldArray
     */
    private function mayLinkFileReferences(array $incomingFieldArray, DataHandler $dataHandler): bool
    {
        foreach ($GLOBALS['TCA'][self::EVENT_TABLE]['columns'] ?? [] as $name => $column) {
            if (($column['config']['type'] ?? '') !== 'file' || !array_key_exists($name, $incomingFieldArray)) {
                continue;
            }
            foreach ($this->relationIds($incomingFieldArray[$name], self::FILE_REFERENCE_TABLE) as $referenceId) {
                if (MathUtility::canBeInterpretedAsInteger($referenceId)
                    && !$this->mayChangeFileReference($this->recordReader->fetch(self::FILE_REFERENCE_TABLE, (int)$referenceId) ?? [], $dataHandler)
                ) {
                    return false;
                }
            }
        }

        return true;
    }

    /**
     * @param array<string, mixed> $incomingFieldArray
     */
    private function mayWriteAppointment(array &$incomingFieldArray, int|string $id, DataHandler $dataHandler): bool
    {
        if (!$this->normalizeSingleSelect($incomingFieldArray, 'event', $dataHandler)) {
            return false;
        }

        $eventUids = [];
        if (MathUtility::canBeInterpretedAsInteger($id)) {
            $eventUids[] = (int)($this->recordReader->fetch(self::ENTRY_TABLE, (int)$id)['event'] ?? 0);
        } else {
            $eventUids[] = $this->parentEventInDatamap((string)$id, $dataHandler);
        }
        if (is_int($incomingFieldArray['event'] ?? null)) {
            $eventUids[] = $incomingFieldArray['event'];
        }

        foreach (array_unique($eventUids) as $eventUid) {
            if ($eventUid > 0 && !$this->mayManageAppointmentsOfEvent($eventUid, $dataHandler)) {
                return false;
            }
        }

        return true;
    }

    private function mayRunCommand(string $command, string $table, int $id, DataHandler $dataHandler): bool
    {
        $backendUser = $dataHandler->BE_USER;

        if ($table === self::FILE_REFERENCE_TABLE) {
            return $this->mayChangeFileReference($this->recordReader->fetch(self::FILE_REFERENCE_TABLE, $id) ?? [], $dataHandler);
        }

        if ($table === self::ENTRY_TABLE) {
            $eventUid = (int)($this->recordReader->fetch(self::ENTRY_TABLE, $id)['event'] ?? 0);

            return $eventUid <= 0 || $this->mayManageAppointmentsOfEvent($eventUid, $dataHandler);
        }

        $event = $this->recordReader->fetch(self::EVENT_TABLE, $id);
        if ($event === null) {
            return true;
        }

        return $command === 'copy'
            ? $this->policy->canCopyEvent($backendUser, $event)
            : $this->policy->canEditEvent($backendUser, $event);
    }

    private function mayManageAppointmentsOfEvent(int $eventUid, DataHandler $dataHandler): bool
    {
        $event = $this->recordReader->fetch(self::EVENT_TABLE, $eventUid);

        return $event === null || $this->policy->canManageAppointmentsOf($dataHandler->BE_USER, $event);
    }

    /**
     * The read-only form of an event whose appointments the user manages resubmits the event's
     * file references; their changes are checked once DataHandler knows which fields changed.
     *
     * @param array<string, mixed> $reference
     */
    private function belongsToReadOnlyFormOf(array $reference, DataHandler $dataHandler): bool
    {
        if (($reference['tablenames'] ?? '') !== self::EVENT_TABLE || !MathUtility::canBeInterpretedAsInteger($reference['uid_foreign'] ?? null)) {
            return false;
        }
        $event = $this->recordReader->fetch(self::EVENT_TABLE, (int)$reference['uid_foreign']);

        return $event !== null
            && !$this->policy->canEditEvent($dataHandler->BE_USER, $event)
            && $this->policy->canManageAppointmentsOf($dataHandler->BE_USER, $event);
    }

    /**
     * The files of an event are part of its content: the stored and the submitted target of a
     * reference both need the right to edit that event. References created while an event is
     * copied belong to the copy.
     *
     * @param array<string, mixed> $incomingFieldArray
     */
    private function mayWriteFileReference(array $incomingFieldArray, int|string $id, DataHandler $dataHandler): bool
    {
        if (!MathUtility::canBeInterpretedAsInteger($id)) {
            return $this->copyDepth > 0 || $this->mayChangeFileReference($incomingFieldArray, $dataHandler);
        }

        $storedReference = $this->recordReader->fetch(self::FILE_REFERENCE_TABLE, (int)$id) ?? [];
        if ($this->belongsToReadOnlyFormOf($storedReference, $dataHandler)) {
            $this->readOnlyRecords[self::FILE_REFERENCE_TABLE][(int)$id] = true;
            return true;
        }

        return $this->mayChangeFileReference($storedReference, $dataHandler)
            && $this->mayChangeFileReference($incomingFieldArray + $storedReference, $dataHandler);
    }

    /**
     * @param array<string, mixed> $reference
     */
    private function mayChangeFileReference(array $reference, DataHandler $dataHandler): bool
    {
        if (($reference['tablenames'] ?? '') !== self::EVENT_TABLE || !MathUtility::canBeInterpretedAsInteger($reference['uid_foreign'] ?? null)) {
            return true;
        }
        $event = $this->recordReader->fetch(self::EVENT_TABLE, (int)$reference['uid_foreign']);

        return $event === null || $this->policy->canEditEvent($dataHandler->BE_USER, $event);
    }

    /**
     * A new appointment created inline has no event yet: its parent is the event whose
     * appointments relation in the same datamap lists it.
     */
    private function parentEventInDatamap(string $appointmentId, DataHandler $dataHandler): int
    {
        foreach ($dataHandler->datamap[self::EVENT_TABLE] ?? [] as $eventId => $fields) {
            if (MathUtility::canBeInterpretedAsInteger($eventId)
                && in_array($appointmentId, $this->relationIds($fields['appointments'] ?? ''), true)
            ) {
                return (int)$eventId;
            }
        }

        return 0;
    }

    /**
     * Reduces a single select value to the record uid DataHandler would store (it url-decodes
     * the value, cuts it at `|` and keeps the first of a list) and writes that uid back, so the
     * checks see what gets stored. Placeholders of records created in the same datamap stay.
     *
     * @param array<string, mixed> $fieldArray
     * @return bool false for a value that is no record uid
     */
    private function normalizeSingleSelect(array &$fieldArray, string $field, DataHandler $dataHandler): bool
    {
        if (!array_key_exists($field, $fieldArray)) {
            return true;
        }

        $value = is_array($fieldArray[$field]) ? implode(',', $fieldArray[$field]) : (string)$fieldArray[$field];
        $first = $dataHandler->checkValue_group_select_explodeSelectGroupValue($value)[0] ?? '0';
        if (str_starts_with($first, 'NEW')) {
            $fieldArray[$field] = $first;
            return true;
        }
        if (!MathUtility::canBeInterpretedAsInteger($first)) {
            return false;
        }

        $fieldArray[$field] = (int)$first;
        return true;
    }

    /**
     * Inline relation values come as a comma list of ids, which may carry the child table as
     * prefix (`<table>_<uid>`).
     *
     * @return list<string>
     */
    private function relationIds(mixed $value, string $childTable = self::ENTRY_TABLE): array
    {
        if (is_array($value)) {
            $value = implode(',', $value);
        }

        return array_map(
            static function (string $id) use ($childTable): string {
                $separator = strrpos($id, '_');
                return $separator !== false && trim(substr($id, 0, $separator)) === $childTable
                    ? trim(substr($id, $separator + 1))
                    : $id;
            },
            GeneralUtility::trimExplode(',', (string)$value, true)
        );
    }

    /**
     * Event columns whose relations DataHandler writes while it processes the field (inline
     * children, file references, MM tables), except the appointments.
     *
     * @return array<string, true>
     */
    private function relationColumnsWrittenDirectly(): array
    {
        $columns = [];
        foreach ($GLOBALS['TCA'][self::EVENT_TABLE]['columns'] ?? [] as $name => $column) {
            $config = $column['config'] ?? [];
            if ($name !== 'appointments'
                && (in_array($config['type'] ?? '', ['inline', 'file', 'category'], true) || isset($config['MM']))
            ) {
                $columns[(string)$name] = true;
            }
        }

        return $columns;
    }

    private function logRefusal(DataHandler $dataHandler, string $table, int|string $id, string $operation): void
    {
        $isExistingRecord = MathUtility::canBeInterpretedAsInteger($id);
        $dataHandler->log(
            $table,
            $isExistingRecord ? (int)$id : 0,
            $isExistingRecord ? SystemLogDatabaseAction::UPDATE : SystemLogDatabaseAction::INSERT,
            null,
            SystemLogErrorClassification::USER_ERROR,
            'Attempt to {operation} record "{table}:{uid}" refused by the event workflow permissions',
            null,
            ['operation' => $operation, 'table' => $table, 'uid' => $id]
        );
    }
}
