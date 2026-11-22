<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Config;

use Hryvinskyi\AdminSetupWizard\Api\ConfigFieldLookupInterface;
use Hryvinskyi\AdminSetupWizard\Model\Config\SettingLocks;
use Magento\Config\Model\Config\Reader\Source\Deployed\SettingChecker;
use Magento\Config\Model\Config\Structure\Element\Field;
use Magento\Config\Model\Config\Structure\ElementVisibilityInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use PHPUnit\Framework\TestCase;

/**
 * A path is fixed at a scope exactly when the configuration page would refuse to change it there: everywhere when the
 * default scope is fixed, else where the platform's checker says that scope is fixed; a website's lock leaves its store
 * views free; everywhere, for a reason of its own, when the page's visibility rule hides or disables the field. A fixed
 * scope reports the value the store reads there
 */
class SettingLocksTest extends TestCase
{
    private const DEFAULT_FIXED = 'section/group/default_fixed';
    private const WEBSITE_FIXED = 'section/group/website_fixed';
    private const FREE = 'section/group/free';
    private const DISABLED = 'section/stored/disabled';
    private const HIDDEN = 'section/group/hidden';
    private const FIELDLESS = 'section/group/fieldless';
    private const DEPLOYED = 'This setting is fixed in the deployment configuration and cannot be changed here.';
    private const CONCEALED = 'The configuration page does not let this setting be changed in this installation.';

    /**
     * A path fixed at the default scope is fixed at every scope of the tree
     *
     * @return void
     */
    public function testDefaultLockFixesEveryScope(): void
    {
        $locks = $this->locks()->read([self::DEFAULT_FIXED], $this->scopes());

        self::assertSame(['default', 'website:1', 'store:1'], array_keys($locks[self::DEFAULT_FIXED] ?? []));
        self::assertSame(
            ['message' => self::DEPLOYED, 'value' => 'websites:base'],
            $locks[self::DEFAULT_FIXED]['website:1'] ?? null
        );
    }

    /**
     * A path fixed for a website is fixed there alone: not at the default scope, not at the store views below it
     *
     * @return void
     */
    public function testWebsiteLockLeavesItsStoreViewsFree(): void
    {
        $locks = $this->locks()->read([self::WEBSITE_FIXED, self::FREE], $this->scopes());

        self::assertSame([self::WEBSITE_FIXED], array_keys($locks));
        self::assertSame(['website:1'], array_keys($locks[self::WEBSITE_FIXED]));
        self::assertSame('websites:base', $locks[self::WEBSITE_FIXED]['website:1']['value']);
    }

    /**
     * A field the page's visibility rule disables or hides, asked by its place on the page, is fixed at every scope
     * with the page's own reason and the value read there; a path without a field is not fixed
     *
     * @return void
     */
    public function testConcealedFieldIsFixedEverywhere(): void
    {
        $locks = $this->locks()->read([self::DISABLED, self::HIDDEN, self::FIELDLESS, self::FREE], $this->scopes());

        self::assertSame([self::DISABLED, self::HIDDEN], array_keys($locks));
        foreach ([self::DISABLED, self::HIDDEN] as $path) {
            self::assertSame(['default', 'website:1', 'store:1'], array_keys($locks[$path]));
            self::assertSame(
                ['message' => self::CONCEALED, 'value' => 'stores:en'],
                $locks[$path]['store:1']
            );
        }
    }

    /**
     * Where the deployment configuration fixes a scope of a concealed field, its reason is the one reported there
     *
     * @return void
     */
    public function testDeploymentReasonComesFirst(): void
    {
        $locks = $this->locks()->read([self::WEBSITE_FIXED], $this->scopes());
        self::assertSame(self::DEPLOYED, $locks[self::WEBSITE_FIXED]['website:1']['message']);

        $both = $this->locks([self::WEBSITE_FIXED => 'section/group/website_fixed'])
            ->read([self::WEBSITE_FIXED], $this->scopes());
        self::assertSame(
            ['default' => self::CONCEALED, 'website:1' => self::DEPLOYED, 'store:1' => self::CONCEALED],
            array_map(static fn (array $lock): string => $lock['message'], $both[self::WEBSITE_FIXED])
        );
    }

    /**
     * The tree: the default scope, one website and its store view
     *
     * @return list<array{id: string, type: 'default'|'website'|'store', name: string, code: string,
     *     parent: string|null}>
     */
    private function scopes(): array
    {
        return [
            ['id' => 'default', 'type' => 'default', 'name' => 'Default Config', 'code' => '', 'parent' => null],
            ['id' => 'website:1', 'type' => 'website', 'name' => 'Main', 'code' => 'base', 'parent' => 'default'],
            ['id' => 'store:1', 'type' => 'store', 'name' => 'English', 'code' => 'en', 'parent' => 'website:1'],
        ];
    }

    /**
     * Build the locks over a checker that fixes one path at the default scope and one for the website `base`, a
     * config that reads `<scope type>:<scope code>` everywhere, and a page whose visibility rule disables the field
     * at `section/page/disabled` (stored under another path) and hides the one at `section/group/hidden`
     *
     * @param array<string, string> $concealedFields Further paths whose field the rule disables, mapped to their
     *     place on the page
     * @return SettingLocks
     */
    private function locks(array $concealedFields = []): SettingLocks
    {
        $checker = $this->createMock(SettingChecker::class);
        $checker->method('isReadOnly')->willReturnCallback(
            static fn (string $path, string $scope, ?string $code = null): bool =>
                ($path === self::DEFAULT_FIXED && $scope === ScopeConfigInterface::SCOPE_TYPE_DEFAULT)
                || ($path === self::WEBSITE_FIXED && $scope === 'websites' && $code === 'base')
        );
        $config = $this->createMock(ScopeConfigInterface::class);
        $config->method('getValue')->willReturnCallback(
            static fn (string $path, string $scope, ?string $code = null): string => $scope . ':' . ($code ?? '')
        );

        $visibility = $this->createMock(ElementVisibilityInterface::class);
        $disabled = ['section/page/disabled', ...array_values($concealedFields)];
        $visibility->method('isDisabled')->willReturnCallback(
            static fn (string $path): bool => in_array($path, $disabled, true)
        );
        $visibility->method('isHidden')->willReturnCallback(
            static fn (string $path): bool => $path === self::HIDDEN
        );
        $pagePaths = $concealedFields + [
            self::DISABLED => 'section/page/disabled',
            self::HIDDEN => self::HIDDEN,
            self::FREE => self::FREE,
            self::DEFAULT_FIXED => self::DEFAULT_FIXED,
            self::WEBSITE_FIXED => 'section/group/shown',
        ];
        $fields = [];
        foreach ($pagePaths as $path => $pagePath) {
            $field = $this->createMock(Field::class);
            $field->method('getPath')->willReturn($pagePath);
            $fields[$path] = $field;
        }

        return new SettingLocks($checker, $config, $visibility, $this->fieldLookup($fields));
    }

    /**
     * A field lookup that finds the fields given for their paths, and no field for any other path
     *
     * @param array<string, Field> $fields
     * @return ConfigFieldLookupInterface
     */
    private function fieldLookup(array $fields): ConfigFieldLookupInterface
    {
        return new class ($fields) implements ConfigFieldLookupInterface {
            /**
             * The fields found, keyed by the path each stores under
             *
             * @var array<string, Field>
             */
            private readonly array $fields;

            /**
             * @param array<string, Field> $fields
             */
            public function __construct(array $fields)
            {
                $this->fields = $fields;
            }

            /**
             * @inheritDoc
             */
            public function find(string $configPath): ?Field
            {
                return $this->fields[$configPath] ?? null;
            }
        };
    }
}
