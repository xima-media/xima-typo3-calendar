<?php

declare(strict_types=1);

namespace Xima\XimaTypo3Calendar\Tests\Unit\Service;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;
use TYPO3\CMS\Core\Configuration\Exception\ExtensionConfigurationExtensionNotConfiguredException;
use TYPO3\CMS\Core\Configuration\Exception\ExtensionConfigurationPathDoesNotExistException;
use TYPO3\CMS\Core\Configuration\ExtensionConfiguration;
use Xima\XimaTypo3Calendar\Service\UnrestrictedRecordTypesService;

final class UnrestrictedRecordTypesServiceTest extends TestCase
{
    /**
     * @return iterable<string, array{mixed}>
     */
    public static function notConfiguredValues(): iterable
    {
        yield 'empty string' => [''];
        yield 'null' => [null];
        yield 'array' => [['private-event']];
    }

    #[Test]
    #[DataProvider('notConfiguredValues')]
    public function returnsNoRecordTypesWhenTheSettingIsNotAString(mixed $configured): void
    {
        $extensionConfiguration = self::createStub(ExtensionConfiguration::class);
        $extensionConfiguration->method('get')->willReturn($configured);

        self::assertSame([], (new UnrestrictedRecordTypesService($extensionConfiguration))->get());
    }

    /**
     * @return iterable<string, array{\Throwable}>
     */
    public static function missingConfigurationExceptions(): iterable
    {
        yield 'extension not configured' => [new ExtensionConfigurationExtensionNotConfiguredException('', 1)];
        yield 'path does not exist' => [new ExtensionConfigurationPathDoesNotExistException('', 2)];
    }

    #[Test]
    #[DataProvider('missingConfigurationExceptions')]
    public function returnsNoRecordTypesWhenTheConfigurationIsMissing(\Throwable $exception): void
    {
        $extensionConfiguration = self::createStub(ExtensionConfiguration::class);
        $extensionConfiguration->method('get')->willThrowException($exception);

        self::assertSame([], (new UnrestrictedRecordTypesService($extensionConfiguration))->get());
    }

    #[Test]
    public function returnsTheTrimmedRecordTypesWithoutEmptyEntries(): void
    {
        $extensionConfiguration = self::createStub(ExtensionConfiguration::class);
        $extensionConfiguration->method('get')->willReturn(' internal , ,private-event');

        self::assertSame(
            ['internal', 'private-event'],
            (new UnrestrictedRecordTypesService($extensionConfiguration))->get()
        );
    }
}
