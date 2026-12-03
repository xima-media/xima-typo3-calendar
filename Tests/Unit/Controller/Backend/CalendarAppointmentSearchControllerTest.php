<?php

declare(strict_types=1);

namespace Xima\XimaTypo3Calendar\Tests\Unit\Controller\Backend;

use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;
use Psr\EventDispatcher\EventDispatcherInterface;
use TYPO3\CMS\Core\Http\ServerRequest;
use Xima\XimaTypo3Calendar\Controller\Backend\CalendarAppointmentSearchController;
use Xima\XimaTypo3Calendar\Domain\Repository\EntryRepository;

final class CalendarAppointmentSearchControllerTest extends TestCase
{
    #[Test]
    public function emptySearchTermReturnsNoResultsWithoutQueryingTheRepository(): void
    {
        $repository = $this->createMock(EntryRepository::class);
        $repository->expects(self::never())->method('searchBackendCalendarEntries');

        $response = $this->controller($repository)->searchAction(
            (new ServerRequest('https://example.com/typo3/'))->withQueryParams(['q' => '  ']),
        );

        self::assertSame(200, $response->getStatusCode());
        self::assertSame(['results' => []], $this->decode($response->getBody()->getContents()));
    }

    #[Test]
    public function nonEmptySearchTermReturnsSerializedRepositoryResults(): void
    {
        $repository = $this->createMock(EntryRepository::class);
        $repository->expects(self::once())
            ->method('searchBackendCalendarEntries')
            ->with(
                'Summer',
                [3, 4],
                0,
                ['filters' => ['categories' => [2]]],
            )
            ->willReturn([[
                'uid' => 7,
                'pid' => 0,
                'title' => 'Summer appointment',
                'start_date' => 1767225600,
                'end_date' => 1767229200,
                'all_day' => 0,
                'calendar' => 1,
                'calendar_title' => 'Main calendar',
                'event_title' => 'Summer event',
                'event_uid' => 0,
                'event_language' => 0,
                'event_owner' => 0,
                'description' => null,
                'event_description' => null,
                'canceled' => 0,
                'speakers' => null,
                'location_name' => null,
            ]]);

        $response = $this->controller($repository)->searchAction(
            (new ServerRequest('https://example.com/typo3/'))->withQueryParams([
                'q' => 'Summer',
                'calendars' => ['3', '4'],
                'filters' => json_encode(['categories' => ['2']], JSON_THROW_ON_ERROR),
            ]),
        );

        self::assertSame(200, $response->getStatusCode());
        $results = $this->decode($response->getBody()->getContents())['results'];
        self::assertCount(1, $results);
        self::assertSame('entry-7', $results[0]['id']);
        self::assertSame('Summer appointment (Summer event)', $results[0]['title']);
    }

    private function controller(EntryRepository $repository): CalendarAppointmentSearchController
    {
        return new CalendarAppointmentSearchController(
            $repository,
            $this->createMock(EventDispatcherInterface::class),
        );
    }

    /** @return array<string, mixed> */
    private function decode(string $body): array
    {
        return json_decode($body, true, 512, JSON_THROW_ON_ERROR);
    }
}
