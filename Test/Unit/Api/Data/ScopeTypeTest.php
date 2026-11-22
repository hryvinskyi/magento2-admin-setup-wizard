<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Api\Data;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * A reach reaches its own level and every level above it; two reaches together allow the shallower one
 */
class ScopeTypeTest extends TestCase
{
    /**
     * Every reach against every level
     *
     * @param ScopeType $reach
     * @param ScopeType $scope
     * @param bool $reaches
     * @return void
     */
    #[DataProvider('pairs')]
    public function testReach(ScopeType $reach, ScopeType $scope, bool $reaches): void
    {
        self::assertSame($reaches, $reach->reaches($scope));
    }

    /**
     * The nine pairs of reach and level
     *
     * @return array<string, array{ScopeType, ScopeType, bool}>
     */
    public static function pairs(): array
    {
        return [
            'default reaches default' => [ScopeType::Default, ScopeType::Default, true],
            'default does not reach a website' => [ScopeType::Default, ScopeType::Website, false],
            'default does not reach a store view' => [ScopeType::Default, ScopeType::Store, false],
            'website reaches default' => [ScopeType::Website, ScopeType::Default, true],
            'website reaches a website' => [ScopeType::Website, ScopeType::Website, true],
            'website does not reach a store view' => [ScopeType::Website, ScopeType::Store, false],
            'store reaches default' => [ScopeType::Store, ScopeType::Default, true],
            'store reaches a website' => [ScopeType::Store, ScopeType::Website, true],
            'store reaches a store view' => [ScopeType::Store, ScopeType::Store, true],
        ];
    }

    /**
     * Limiting a reach by another keeps the shallower of the two, in either order
     *
     * @return void
     */
    public function testLimitedToKeepsTheShallowerReach(): void
    {
        self::assertSame(ScopeType::Website, ScopeType::Store->limitedTo(ScopeType::Website));
        self::assertSame(ScopeType::Website, ScopeType::Website->limitedTo(ScopeType::Store));
        self::assertSame(ScopeType::Default, ScopeType::Store->limitedTo(ScopeType::Default));
        self::assertSame(ScopeType::Default, ScopeType::Default->limitedTo(ScopeType::Store));
        self::assertSame(ScopeType::Store, ScopeType::Store->limitedTo(ScopeType::Store));
    }
}
