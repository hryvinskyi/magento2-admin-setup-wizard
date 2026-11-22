<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Scope;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidScopeIdException;
use Hryvinskyi\AdminSetupWizard\Model\Scope\ScopeId;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * A scope id is read from `default`, `website:<id>` or `store:<id>` and written back the same; anything else is refused
 */
class ScopeIdTest extends TestCase
{
    /**
     * Each well-formed scope id reads its type and id, and writes back as it was read
     *
     * @param string $value
     * @param ScopeType $type
     * @param int $id
     * @return void
     */
    #[DataProvider('scopeIds')]
    public function testWellFormedScopeIdIsRead(string $value, ScopeType $type, int $id): void
    {
        $scopeId = new ScopeId($value);

        self::assertSame($type, $scopeId->getType());
        self::assertSame($id, $scopeId->getId());
        self::assertSame($value, $scopeId->toString());
    }

    /**
     * Anything but a well-formed scope id is refused, naming it
     *
     * @param string $value
     * @return void
     */
    #[DataProvider('notScopeIds')]
    public function testMalformedScopeIdIsRefused(string $value): void
    {
        try {
            new ScopeId($value);
            self::fail(sprintf('"%s" was read as a scope.', $value));
        } catch (InvalidScopeIdException $refusal) {
            self::assertSame($value, $refusal->getScopeId());
            self::assertSame(sprintf('"%s" is not a scope.', $value), $refusal->getMessage());
        }
    }

    /**
     * @return array<string, array{string, ScopeType, int}>
     */
    public static function scopeIds(): array
    {
        return [
            'default' => ['default', ScopeType::Default, 0],
            'website' => ['website:1', ScopeType::Website, 1],
            'store view' => ['store:42', ScopeType::Store, 42],
            'ten digits' => ['store:9999999999', ScopeType::Store, 9999999999],
        ];
    }

    /**
     * @return array<string, array{string}>
     */
    public static function notScopeIds(): array
    {
        return [
            'empty' => [''],
            'capitalised default' => ['Default'],
            'website without id' => ['website:'],
            'zero id' => ['store:0'],
            'leading zero' => ['store:01'],
            'negative id' => ['website:-1'],
            'plural type' => ['stores:1'],
            'default with an id' => ['default:1'],
            'eleven digits' => ['store:12345678901'],
            'trailing text' => ['store:1 '],
            'trailing line break' => ["store:1\n"],
        ];
    }
}
