<?php

namespace Xima\XimaTypo3Calendar\Domain\Repository;

use Doctrine\DBAL\Exception;
use Psr\EventDispatcher\EventDispatcherInterface;
use TYPO3\CMS\Core\Database\Connection;
use TYPO3\CMS\Core\Database\ConnectionPool;
use TYPO3\CMS\Extbase\Persistence\Repository;
use Xima\XimaTypo3Calendar\Event\ApplyCalendarFilterEvent;
use Xima\XimaTypo3Calendar\Event\BuildCalendarEntriesQueryEvent;
use Xima\XimaTypo3Calendar\Utility\CalendarFeedRequestUtility;

class EntryRepository extends Repository
{
    private const TABLE = 'tx_ximatypo3calendar_domain_model_entry';
    private const MAX_SEARCH_RESULTS = 50;

    public function __construct(
        private readonly ConnectionPool $connectionPool,
        protected EventDispatcherInterface $eventDispatcher,
    ) {
    }

    /**
     * Returns the last-write timestamps of the given entries, keyed by uid.
     *
     * `tstamp` is a control field rather than a TCA column, so Extbase never maps it onto the
     * domain model and it has to be read from the row.
     *
     * @param int[] $uids
     * @return array<int, int>
     * @throws Exception
     */
    public function getTimestampsByUids(array $uids): array
    {
        if ($uids === []) {
            return [];
        }

        $queryBuilder = $this->connectionPool->getQueryBuilderForTable(self::TABLE);
        $queryBuilder->getRestrictions()->removeAll();

        $rows = $queryBuilder
            ->select('uid', 'tstamp')
            ->from(self::TABLE)
            ->where(
                $queryBuilder->expr()->in(
                    'uid',
                    $queryBuilder->createNamedParameter($uids, Connection::PARAM_INT_ARRAY)
                )
            )
            ->executeQuery()
            ->fetchAllAssociative();

        $timestamps = [];
        foreach ($rows as $row) {
            $timestamps[(int)$row['uid']] = (int)$row['tstamp'];
        }

        return $timestamps;
    }

    /**
     * @param int[] $calendarUids
     * @param array<string, mixed> $filters
     * @throws Exception
     */
    public function getBackendCalendarEntries(
        int $startTime,
        int $endTime,
        array $calendarUids = [],
        int $languageId = 0,
        array $filters = [],
        ?string $searchTerm = null,
    ): array {
        $queryBuilder = $this->connectionPool->getQueryBuilderForTable(self::TABLE);
        $entryEndDateExpression = 'COALESCE(NULLIF('
            . $queryBuilder->quoteIdentifier('e.end_date')
            . ', 0), '
            . $queryBuilder->quoteIdentifier('e.start_date')
            . ')';

        $queryBuilder
            ->select(
                'e.uid',
                'e.pid',
                'e.title',
                'e.start_date',
                'e.end_date',
                'e.all_day',
                'e.calendar',
                'e.description',
                'e.canceled',
                'e.speakers',
                'c.title as calendar_title',
                'c.uid as calendar_uid',
                'v.title as event_title',
                'v.uid as event_uid',
                'v.description as event_description',
                'v.language as event_language',
                'v.owner as event_owner',
                'loc.name as location_name',
            )
            ->from(self::TABLE, 'e')
            ->leftJoin('e', 'tx_ximatypo3calendar_domain_model_calendar', 'c', 'e.calendar = c.uid')
            ->leftJoin('e', 'tx_ximatypo3calendar_domain_model_event', 'v', 'e.event = v.uid')
            ->leftJoin('e', 'tx_ximatypo3calendar_domain_model_location', 'loc', 'e.location = loc.uid')
            ->where(
                $queryBuilder->expr()->lte('e.start_date', $queryBuilder->createNamedParameter($endTime, Connection::PARAM_INT)),
                $entryEndDateExpression . ' >= ' . $queryBuilder->createNamedParameter($startTime, Connection::PARAM_INT),
                $queryBuilder->expr()->eq('e.deleted', $queryBuilder->createNamedParameter(0, Connection::PARAM_INT))
            );

        if ($calendarUids !== []) {
            $queryBuilder->andWhere(
                $queryBuilder->expr()->in(
                    'e.calendar',
                    $queryBuilder->createNamedParameter($calendarUids, Connection::PARAM_INT_ARRAY),
                )
            );
        }

        $searchTerm = trim((string)$searchTerm);
        if ($searchTerm !== '') {
            $searchParameter = $queryBuilder->createNamedParameter(
                '%' . $queryBuilder->escapeLikeWildcards($searchTerm) . '%',
            );
            $queryBuilder->andWhere($queryBuilder->expr()->or(
                $queryBuilder->expr()->like('e.title', $searchParameter),
                $queryBuilder->expr()->like('v.title', $searchParameter),
            ));
        }

        $buildEvent = new BuildCalendarEntriesQueryEvent(
            queryBuilder: $queryBuilder,
            languageId: $languageId,
        );

        $this->eventDispatcher->dispatch($buildEvent);

        $queryBuilder = $buildEvent->getQueryBuilder();

        $event = new ApplyCalendarFilterEvent(
            queryBuilder: $queryBuilder,
            filters: $filters,
        );

        $this->eventDispatcher->dispatch($event);

        $queryBuilder = $event->getQueryBuilder();

        if ($searchTerm !== '') {
            $pastExpression = $entryEndDateExpression . ' < ' . time();

            $queryBuilder
                ->addSelectLiteral(
                    'CASE WHEN ' . $pastExpression . ' THEN 1 ELSE 0 END AS search_past',
                    'CASE WHEN NOT (' . $pastExpression . ') THEN e.start_date ELSE 0 END AS search_upcoming_start',
                    'CASE WHEN ' . $pastExpression . ' THEN e.start_date ELSE 0 END AS search_past_start',
                )
                ->orderBy('search_past', 'ASC')
                ->addOrderBy('search_upcoming_start', 'ASC')
                ->addOrderBy('search_past_start', 'DESC')
                ->addOrderBy('e.uid', 'ASC')
                ->setMaxResults(self::MAX_SEARCH_RESULTS);
        }

        return $queryBuilder->executeQuery()->fetchAllAssociative();
    }

    /**
     * Returns all matching backend appointments, independent of the visible calendar range.
     * Upcoming appointments are sorted first, while past appointments remain at the bottom.
     *
     * @param int[] $calendarUids
     * @param array<string, mixed> $filters
     * @throws Exception
     */
    public function searchBackendCalendarEntries(
        string $searchTerm,
        array $calendarUids = [],
        int $languageId = 0,
        array $filters = [],
    ): array {
        $searchTerm = trim($searchTerm);
        if ($searchTerm === '') {
            return [];
        }

        $rows = $this->getBackendCalendarEntries(
            0,
            CalendarFeedRequestUtility::DEFAULT_END_TIMESTAMP,
            $calendarUids,
            $languageId,
            $filters,
            $searchTerm,
        );

        return $rows;
    }
}
