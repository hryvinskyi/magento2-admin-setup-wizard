<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Config;

use Hryvinskyi\AdminSetupWizard\Model\Config\BuiltInDefaults;
use Magento\Framework\App\Config\Initial;
use PHPUnit\Framework\TestCase;

/**
 * The shipped value of a path is read from the merged default config: a scalar is its text, anything else nothing
 */
class BuiltInDefaultsTest extends TestCase
{
    /**
     * A leaf ships its text, a number its digits; a group, a missing path and a path through a leaf ship nothing
     *
     * @return void
     */
    public function testShippedValuesAreReadByPath(): void
    {
        $initial = $this->createMock(Initial::class);
        $initial->method('getData')->with('default')->willReturn([
            'section' => [
                'general' => ['layout' => 'compact', 'size' => 25, 'empty' => ''],
            ],
        ]);

        self::assertSame(
            [
                'section/general/layout' => 'compact',
                'section/general/size' => '25',
                'section/general/empty' => '',
                'section/general' => null,
                'section/general/missing' => null,
                'section/general/layout/deeper' => null,
            ],
            (new BuiltInDefaults($initial))->read([
                'section/general/layout',
                'section/general/size',
                'section/general/empty',
                'section/general',
                'section/general/missing',
                'section/general/layout/deeper',
            ])
        );
    }
}
