<?php

declare(strict_types=1);

namespace Xima\XimaTypo3Calendar\Controller\Backend;

use Psr\EventDispatcher\EventDispatcherInterface;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use TYPO3\CMS\Core\Http\JsonResponse;
use Xima\XimaTypo3Calendar\Domain\Repository\EntryRepository;
use Xima\XimaTypo3Calendar\Serializer\VkurkoCalendarSerializer;
use Xima\XimaTypo3Calendar\Utility\CalendarFeedRequestUtility;

final class CalendarAppointmentSearchController
{
    public function __construct(
        private readonly EntryRepository $entryRepository,
        private readonly EventDispatcherInterface $eventDispatcher,
    ) {
    }

    public function searchAction(ServerRequestInterface $request): ResponseInterface
    {
        $queryParams = $request->getQueryParams();
        $searchTerm = trim((string)($queryParams['q'] ?? ''));
        if ($searchTerm === '') {
            return new JsonResponse(['results' => []]);
        }

        $rows = $this->entryRepository->searchBackendCalendarEntries(
            $searchTerm,
            CalendarFeedRequestUtility::getCalendarUids($queryParams),
            filters: [
                'filters' => CalendarFeedRequestUtility::getTreeFilters($queryParams),
            ],
        );

        return new JsonResponse([
            'results' => VkurkoCalendarSerializer::serializeBackendEntries(
                $rows,
                eventDispatcher: $this->eventDispatcher,
            ),
        ]);
    }
}
