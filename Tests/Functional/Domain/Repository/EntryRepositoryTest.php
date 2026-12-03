<?php

declare(strict_types=1);

namespace Xima\XimaTypo3Calendar\Tests\Functional\Domain\Repository;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Xima\XimaTypo3Calendar\Domain\Repository\EntryRepository;
use Xima\XimaTypo3Calendar\Tests\Functional\AbstractCalendarFunctionalTestCase;

final class EntryRepositoryTest extends AbstractCalendarFunctionalTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        $this->importCSVDataSet(__DIR__ . '/../../Fixtures/pages.csv');
        $this->importCSVDataSet(__DIR__ . '/../../Fixtures/calendar.csv');
        $this->importCSVDataSet(__DIR__ . '/../../Fixtures/calendar-categories.csv');
        $this->importCSVDataSet(__DIR__ . '/../../Fixtures/categories.csv');
    }

    #[Test]
    public function backendCalendarEntriesIncludeAppointmentsOverlappingTheRequestedWindow(): void
    {
        $rows = $this->get(EntryRepository::class)->getBackendCalendarEntries(
            1767227400,
            1767231000,
        );

        self::assertContains(1, array_map('intval', array_column($rows, 'uid')));
    }

    #[Test]
    public function backendCalendarEntriesCanBeFilteredByEventStatus(): void
    {
        $rows = $this->get(EntryRepository::class)->getBackendCalendarEntries(
            1767225600,
            1767229200,
            [],
            filters: ['statuses' => [2]],
        );

        self::assertSame([1], array_map('intval', array_column($rows, 'uid')));
    }

    #[Test]
    public function backendCalendarEntriesCanBeFilteredByCanceledStatus(): void
    {
        $rows = $this->get(EntryRepository::class)->getBackendCalendarEntries(
            1767225600,
            1767229200,
            [],
            filters: ['statuses' => ['canceled']],
        );

        self::assertSame([2], array_map('intval', array_column($rows, 'uid')));
    }

    #[Test]
    public function canceledStatusNarrowsSelectedEventStatuses(): void
    {
        $rows = $this->get(EntryRepository::class)->getBackendCalendarEntries(
            1767225600,
            1767229200,
            [],
            filters: ['statuses' => [2, 'canceled']],
        );

        self::assertSame([], $rows);
    }

    #[Test]
    public function backendCalendarEntriesCanBeFilteredByParentEventType(): void
    {
        $rows = $this->get(EntryRepository::class)->getBackendCalendarEntries(
            1767225600,
            1767229200,
            [],
            filters: [
                'filters' => [
                    'recordTypes' => ['event'],
                ],
            ],
        );

        self::assertCount(2, $rows);

        $rows = $this->get(EntryRepository::class)->getBackendCalendarEntries(
            1767225600,
            1767229200,
            [],
            filters: [
                'filters' => [
                    'recordTypes' => ['event-appointment'],
                ],
            ],
        );

        self::assertSame([], $rows);
    }

    #[Test]
    public function backendCalendarEntriesCanBeFilteredByCategory(): void
    {
        $rows = $this->get(EntryRepository::class)->getBackendCalendarEntries(
            1767225600,
            1767229200,
            [],
            filters: ['categories' => [2]],
        );

        self::assertSame([2], array_map('intval', array_column($rows, 'uid')));
    }

    #[Test]
    public function backendCalendarEntriesCanBeSearchedByAppointmentOrEventTitle(): void
    {
        $repository = $this->get(EntryRepository::class);

        $rows = $repository->searchBackendCalendarEntries('Live appointment');
        self::assertSame([1], array_map('intval', array_column($rows, 'uid')));

        $rows = $repository->searchBackendCalendarEntries('Draft event');
        self::assertSame([2], array_map('intval', array_column($rows, 'uid')));
    }

    #[Test]
    public function backendAppointmentSearchPrioritizesUpcomingAppointments(): void
    {
        $this->insertSearchOrderingData();

        $rows = $this->get(EntryRepository::class)->searchBackendCalendarEntries('Ordering event');
        $now = time();
        $upcomingStarts = [];
        $pastStarts = [];

        foreach ($rows as $row) {
            $start = (int)($row['start_date'] ?? 0);
            $end = (int)($row['end_date'] ?? 0) ?: $start;
            if ($end < $now) {
                $pastStarts[] = $start;
            } else {
                $upcomingStarts[] = $start;
            }
        }

        self::assertNotEmpty($upcomingStarts);
        self::assertNotEmpty($pastStarts);
        self::assertLessThanOrEqual(50, count($rows));

        $expectedUpcomingStarts = $upcomingStarts;
        sort($expectedUpcomingStarts, SORT_NUMERIC);
        self::assertSame($expectedUpcomingStarts, $upcomingStarts);

        $expectedPastStarts = $pastStarts;
        rsort($expectedPastStarts, SORT_NUMERIC);
        self::assertSame($expectedPastStarts, $pastStarts);
        self::assertSame(
            [...$expectedUpcomingStarts, ...$expectedPastStarts],
            array_map('intval', array_column($rows, 'start_date')),
        );
    }

    private function insertSearchOrderingData(): void
    {
        $eventConnection = $this->getConnectionPool()->getConnectionForTable(self::TABLE_EVENT);
        $eventConnection->insert(self::TABLE_EVENT, [
            'uid' => 10,
            'pid' => 2,
            'record_type' => 'event',
            'title' => 'Ordering event',
            'status' => 2,
            'hidden' => 0,
            'deleted' => 0,
        ]);

        $entryConnection = $this->getConnectionPool()->getConnectionForTable(self::TABLE_ENTRY);
        $now = time();
        foreach ([
            10 => $now + 7200,
            11 => $now + 3600,
            12 => $now - 1800,
            13 => $now - 7200,
        ] as $uid => $startDate) {
            $entryConnection->insert(self::TABLE_ENTRY, [
                'uid' => $uid,
                'pid' => 2,
                'record_type' => 'event-appointment',
                'event' => 10,
                'calendar' => 1,
                'title' => '',
                'start_date' => $startDate,
                'end_date' => $startDate + 900,
                'hidden' => 0,
                'deleted' => 0,
            ]);
        }
    }

    #[Test]
    public function emptyBackendAppointmentSearchReturnsNoResults(): void
    {
        self::assertSame([], $this->get(EntryRepository::class)->searchBackendCalendarEntries('  '));
    }

    /**
     * @return iterable<string, array{int, string}>
     */
    public static function categoryTitlePerLanguageDataProvider(): iterable
    {
        yield 'default language' => [0, 'Vorträge'];
        yield 'translated language' => [1, 'Lectures'];
        yield 'hidden translation falls back to the default' => [2, 'Vorträge'];
        yield 'missing translation falls back to the default' => [3, 'Vorträge'];
    }

    #[Test]
    #[DataProvider('categoryTitlePerLanguageDataProvider')]
    public function backendCalendarEntriesCarryTheCategoryTitleOfTheRequestedLanguage(int $languageId, string $expectedTitle): void
    {
        $rows = $this->get(EntryRepository::class)->getBackendCalendarEntries(
            1767227400,
            1767231000,
            [],
            $languageId,
        );

        $row = array_column($rows, null, 'uid')[1] ?? null;

        self::assertIsArray($row);
        self::assertSame($expectedTitle, $row['event_category_title']);
        self::assertSame(10, (int)$row['event_category_id']);
    }
}
