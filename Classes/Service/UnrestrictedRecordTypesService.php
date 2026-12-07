<?php

declare(strict_types=1);

namespace Xima\XimaTypo3Calendar\Service;

use TYPO3\CMS\Core\Configuration\Exception\ExtensionConfigurationExtensionNotConfiguredException;
use TYPO3\CMS\Core\Configuration\Exception\ExtensionConfigurationPathDoesNotExistException;
use TYPO3\CMS\Core\Configuration\ExtensionConfiguration;
use TYPO3\CMS\Core\Database\Connection;
use TYPO3\CMS\Core\Database\Query\Expression\CompositeExpression;
use TYPO3\CMS\Core\Database\Query\QueryBuilder;
use TYPO3\CMS\Core\Utility\GeneralUtility;
use Xima\XimaTypo3Calendar\Domain\Model\Enum\EventStatus;

/**
 * Event record types listed in `restrictions.unrestrictedRecordTypes`. They are exempt from the
 * status workflow, so events of these types never reach the status LIVE.
 */
final readonly class UnrestrictedRecordTypesService
{
    public function __construct(private ExtensionConfiguration $extensionConfiguration)
    {
    }

    /**
     * @return list<string>
     */
    public function get(): array
    {
        try {
            $configured = $this->extensionConfiguration->get('xima_typo3_calendar', 'restrictions/unrestrictedRecordTypes');
        } catch (ExtensionConfigurationExtensionNotConfiguredException | ExtensionConfigurationPathDoesNotExistException) {
            return [];
        }
        if (!is_string($configured) || $configured === '') {
            return [];
        }

        return GeneralUtility::trimExplode(',', $configured, true);
    }

    /**
     * Condition for event rows that count as published: status LIVE, or an unrestricted record type.
     */
    public function isLiveOrUnrestricted(QueryBuilder $qb, string $eventAlias): CompositeExpression|string
    {
        $isLive = $qb->expr()->eq(
            $eventAlias . '.status',
            $qb->createNamedParameter(EventStatus::LIVE->value, Connection::PARAM_INT)
        );
        $unrestrictedRecordTypes = $this->get();
        if ($unrestrictedRecordTypes === []) {
            return $isLive;
        }

        return $qb->expr()->or(
            $isLive,
            $qb->expr()->in(
                $eventAlias . '.record_type',
                $qb->createNamedParameter($unrestrictedRecordTypes, Connection::PARAM_STR_ARRAY)
            ),
        );
    }
}
