<?php

namespace Xima\XimaTypo3Calendar\Hooks;

use Symfony\Component\DependencyInjection\Attribute\Autoconfigure;
use TYPO3\CMS\Core\Context\Context;
use TYPO3\CMS\Core\DataHandling\DataHandler;
use TYPO3\CMS\Core\Schema\TcaSchemaFactory;
use TYPO3\CMS\Core\Utility\GeneralUtility;
use Xima\XimaTypo3Calendar\Database\RawRecordReader;
use Xima\XimaTypo3Calendar\Domain\Model\Enum\EventStatus;

#[Autoconfigure(public: true)]
/**
 * Maintains the derived workflow columns on events and appointments.
 *
 * Sole writer of approval_date on the event and of modified_date / modified_fields on the
 * appointment; the latter two feed the changed-field list in the live-edit notification.
 *
 * The status column defaults to NULL so record types without the status field stay empty;
 * new events of a record type that shows the field start as DRAFT instead.
 */
class DataHandlerHook
{
    protected bool $updatedEventStatus = false;

    public function __construct(
        protected TcaSchemaFactory $tcaSchemaFactory,
        protected RawRecordReader $recordReader,
    ) {
    }

    public function processDatamap_postProcessFieldArray(string $status, string $table, mixed $id, array &$fieldArray, DataHandler $parentObject): void
    {
        if ($status === 'new'
            && $table === 'tx_ximatypo3calendar_domain_model_event'
            && !isset($fieldArray['status'])
            && $this->recordTypeHasStatusField((string)($fieldArray['record_type'] ?? ''))
        ) {
            $fieldArray['status'] = EventStatus::DRAFT->value;
        }

        if ($status === 'update' && $table === 'tx_ximatypo3calendar_domain_model_event' && array_key_exists('status', $fieldArray)) {
            if ($fieldArray['status'] == EventStatus::LIVE->value) {
                $currentDateTime = GeneralUtility::makeInstance(Context::class)->getPropertyFromAspect('date', 'full');
                $fieldArray['approval_date'] = $currentDateTime->getTimestamp();
            } else {
                $fieldArray['approval_date'] = null;
            }
            $this->updatedEventStatus = true;
        }

        if ($status === 'update' && $table === 'tx_ximatypo3calendar_domain_model_entry') {
            if (count($parentObject->datamap['tx_ximatypo3calendar_domain_model_event'] ?? []) === 1) {
                if ($this->updatedEventStatus) {
                    $fieldArray['modified_date'] = null;
                    $fieldArray['modified_fields'] = '';
                } else {
                    $modifiedFields = array_intersect_key(array_flip(['start_date', 'end_date', 'canceled']), $fieldArray);
                    if (count($modifiedFields) && $this->isAppointmentOfLiveEvent((int)$id)) {
                        $currentDateTime = GeneralUtility::makeInstance(Context::class)->getPropertyFromAspect('date', 'full');
                        $fieldArray['modified_date'] = $currentDateTime->getTimestamp();
                        $history = [];
                        foreach ($modifiedFields as $fieldName => $key) {
                            $history[$fieldName] = $parentObject->getHistoryRecords()[$table . ':' . $id]['oldRecord'][$fieldName] ?? $fieldArray[$fieldName];
                        }
                        $fieldArray['modified_fields'] = json_encode($history);
                    }
                }
            }
        }
    }

    /**
     * The hook instance is shared by every DataHandler run of the request or CLI process.
     */
    public function processDatamap_afterAllOperations(DataHandler $dataHandler): void
    {
        if ($dataHandler->isOuterMostInstance()) {
            $this->updatedEventStatus = false;
        }
    }

    /**
     * Reads the stored status: the read-only form of a live event does not submit it, and a
     * status change in the same save resets the fields through $updatedEventStatus instead.
     */
    private function isAppointmentOfLiveEvent(int $appointmentUid): bool
    {
        $eventUid = (int)($this->recordReader->fetch('tx_ximatypo3calendar_domain_model_entry', $appointmentUid)['event'] ?? 0);
        $event = $eventUid > 0 ? $this->recordReader->fetch('tx_ximatypo3calendar_domain_model_event', $eventUid) : null;

        return (int)($event['status'] ?? -1) === EventStatus::LIVE->value;
    }

    private function recordTypeHasStatusField(string $recordType): bool
    {
        $schema = $this->tcaSchemaFactory->get('tx_ximatypo3calendar_domain_model_event');

        return $schema->hasSubSchema($recordType) && $schema->getSubSchema($recordType)->hasField('status');
    }
}
