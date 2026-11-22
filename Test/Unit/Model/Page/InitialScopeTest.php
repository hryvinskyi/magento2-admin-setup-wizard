<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Page;

use Hryvinskyi\AdminSetupWizard\Model\Page\InitialScope;
use PHPUnit\Framework\TestCase;

/**
 * A wizard's page opens at the store view the request names, else its website, else the default scope; a parameter
 * that names a scope the wizard does not offer is passed over
 */
class InitialScopeTest extends TestCase
{
    private const SCOPES = [
        ['id' => 'default', 'type' => 'default', 'name' => 'Default Config', 'code' => '', 'parent' => null],
        ['id' => 'website:1', 'type' => 'website', 'name' => 'Main', 'code' => 'base', 'parent' => 'default'],
        ['id' => 'store:1', 'type' => 'store', 'name' => 'English', 'code' => 'en', 'parent' => 'website:1'],
        ['id' => 'store:2', 'type' => 'store', 'name' => 'French', 'code' => 'fr', 'parent' => 'website:1'],
    ];

    /**
     * Each combination of parameters opens where the configuration page was, within the scopes offered
     *
     * @return void
     */
    public function testOpensAtTheNarrowestScopeNamed(): void
    {
        $initialScope = new InitialScope();
        $cases = [
            'nothing' => [null, null, 'default'],
            'website' => ['1', null, 'website:1'],
            'store view' => [null, '2', 'store:2'],
            'store view and its website' => ['1', '2', 'store:2'],
            'whole number parameters' => [1, 1, 'store:1'],
            'unknown store view' => ['1', '9', 'website:1'],
            'unknown website' => ['7', null, 'default'],
            'not an id' => ['1x', '-2', 'default'],
            'leading zero' => ['01', '02', 'default'],
            'zero' => ['0', '0', 'default'],
            'empty' => ['', '', 'default'],
            'list' => [['1'], ['2'], 'default'],
        ];
        foreach ($cases as $case => [$website, $store, $expected]) {
            self::assertSame($expected, $initialScope->resolve($website, $store, self::SCOPES), $case);
        }
    }

    /**
     * A wizard whose reach stops short of the scope the address names opens at the scope it offers
     *
     * @return void
     */
    public function testScopeBeyondTheWizardsReachOpensWithinIt(): void
    {
        $initialScope = new InitialScope();

        self::assertSame('default', $initialScope->resolve('1', '2', [self::SCOPES[0]]));
        self::assertSame('website:1', $initialScope->resolve('1', '2', [self::SCOPES[0], self::SCOPES[1]]));
    }
}
