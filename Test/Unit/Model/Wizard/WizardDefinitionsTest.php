<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Wizard;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardDefinitions;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\WizardDefinitionFactoryFake;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Wizards are declared as data under their ids and read when asked for: every key reaches the definition, the
 * optional ones fall back to their defaults, and a wrong declaration fails its own wizard alone, naming it
 */
class WizardDefinitionsTest extends TestCase
{
    private const VALID = [
        'title' => 'Set up the test feature',
        'acl_resource' => 'Magento_Backend::admin',
        'menu_id' => 'Magento_Backend::stores',
        'config_section' => 'general',
        'close_route' => 'adminhtml/dashboard/index',
    ];

    /**
     * Every declared key reaches the definition as declared
     *
     * @return void
     */
    public function testDeclarationBecomesTheDefinition(): void
    {
        $definition = $this->definitions([
            'test_wizard' => self::VALID + [
                'breadcrumbs' => ['first' => 'Stores', 'second' => 'Test feature'],
                'icon' => 'sliders-2',
                'reach' => 'website',
            ],
        ])->get('test_wizard');

        self::assertSame('test_wizard', $definition->getId());
        self::assertSame('Set up the test feature', $definition->getTitle());
        self::assertSame(['Stores', 'Test feature'], $definition->getBreadcrumbs());
        self::assertSame('sliders-2', $definition->getIcon());
        self::assertSame('Magento_Backend::admin', $definition->getAclResource());
        self::assertSame('Magento_Backend::stores', $definition->getMenuId());
        self::assertSame('general', $definition->getConfigSection());
        self::assertSame('adminhtml/dashboard/index', $definition->getCloseRoute());
        self::assertSame(ScopeType::Website, $definition->getReach());
    }

    /**
     * A close route may name the page it leads to with parameters after its action, as a menu item's action does
     *
     * @return void
     */
    public function testCloseRouteMayCarryParameters(): void
    {
        $definition = $this->definitions([
            'test_wizard' => ['close_route' => 'adminhtml/system_config/edit/section/general'] + self::VALID,
        ])->get('test_wizard');

        self::assertSame('adminhtml/system_config/edit/section/general', $definition->getCloseRoute());
    }

    /**
     * A wizard declared without breadcrumbs, icon or reach has none, none, and reaches store views
     *
     * @return void
     */
    public function testOptionalKeysFallBackToTheirDefaults(): void
    {
        $definition = $this->definitions(['test_wizard' => self::VALID])->get('test_wizard');

        self::assertSame([], $definition->getBreadcrumbs());
        self::assertSame('', $definition->getIcon());
        self::assertSame(ScopeType::Store, $definition->getReach());
    }

    /**
     * The same wizard is answered by the same definition for the rest of the request
     *
     * @return void
     */
    public function testDefinitionIsBuiltOnce(): void
    {
        $definitions = $this->definitions(['test_wizard' => self::VALID]);

        self::assertSame($definitions->get('test_wizard'), $definitions->get('test_wizard'));
    }

    /**
     * An id nobody declared is unknown, and is not had; a declared one is had, even when it cannot be used
     *
     * @return void
     */
    public function testUnknownWizardIsRefused(): void
    {
        $definitions = $this->definitions(['test_wizard' => self::VALID, 'other_wizard' => 'broken']);

        self::assertTrue($definitions->has('test_wizard'));
        self::assertTrue($definitions->has('other_wizard'));
        self::assertFalse($definitions->has('missing_wizard'));
        try {
            $definitions->get('missing_wizard');
            self::fail('An undeclared wizard was answered.');
        } catch (UnknownWizardException $refusal) {
            self::assertSame('missing_wizard', $refusal->getWizardId());
        }
    }

    /**
     * A wrong declaration is refused when its wizard is asked for, naming the wizard, while the other wizard still
     * answers
     *
     * @param mixed $declaration
     * @param string $reason
     * @param string $message
     * @return void
     */
    #[DataProvider('wrongDeclarations')]
    public function testWrongDeclarationFailsOnlyItsWizard(mixed $declaration, string $reason, string $message): void
    {
        $definitions = $this->definitions(['other_wizard' => $declaration, 'test_wizard' => self::VALID]);

        try {
            $definitions->get('other_wizard');
            self::fail('A wrong declaration was answered.');
        } catch (InvalidDeclarationException $refusal) {
            self::assertSame($reason, $refusal->getReason());
            self::assertStringContainsString('"other_wizard"', $refusal->getMessage());
            self::assertStringContainsString($message, $refusal->getMessage());
        }
        self::assertSame('test_wizard', $definitions->get('test_wizard')->getId());
    }

    /**
     * Declarations each wizard registry refuses, with the reason and part of the message
     *
     * @return array<string, array{mixed, string, string}>
     */
    public static function wrongDeclarations(): array
    {
        $declaration = InvalidDeclarationException::REASON_DECLARATION;

        return [
            'not an array' => ['Set up', $declaration, 'other than an array'],
            'an unknown key' => [self::VALID + ['titel' => 'x'], $declaration, 'unknown keys: titel'],
            'no title' => [array_diff_key(self::VALID, ['title' => 1]), $declaration, 'needs "title" as text'],
            'a blank title' => [['title' => '  '] + self::VALID, InvalidDeclarationException::REASON_TITLE, 'title'],
            'breadcrumbs not a list' => [self::VALID + ['breadcrumbs' => 'Stores'], $declaration, 'breadcrumbs'],
            'a blank breadcrumb' => [
                self::VALID + ['breadcrumbs' => ['Stores', ' ']],
                InvalidDeclarationException::REASON_BREADCRUMBS,
                'breadcrumb',
            ],
            'an icon with capitals' => [
                self::VALID + ['icon' => 'Gear'],
                InvalidDeclarationException::REASON_ICON,
                'icon',
            ],
            'an access rule without a module' => [
                ['acl_resource' => 'admin'] + self::VALID,
                InvalidDeclarationException::REASON_ACL_RESOURCE,
                '"admin"',
            ],
            'a menu item without a module' => [
                ['menu_id' => 'stores'] + self::VALID,
                InvalidDeclarationException::REASON_MENU_ID,
                '"stores"',
            ],
            'a section with a slash' => [
                ['config_section' => 'general/locale'] + self::VALID,
                InvalidDeclarationException::REASON_CONFIG_SECTION,
                '"general/locale"',
            ],
            'a route of four segments' => [
                ['close_route' => 'a/b/c/d'] + self::VALID,
                InvalidDeclarationException::REASON_CLOSE_ROUTE,
                '"a/b/c/d"',
            ],
            'a parameter pair after a route of two segments' => [
                ['close_route' => 'a/b/section/general'] + self::VALID,
                InvalidDeclarationException::REASON_CLOSE_ROUTE,
                '"a/b/section/general"',
            ],
            'an unknown reach' => [
                self::VALID + ['reach' => 'stores'],
                InvalidDeclarationException::REASON_REACH,
                '"stores"',
            ],
            'a reach not text' => [self::VALID + ['reach' => 2], $declaration, 'needs "reach" as text'],
        ];
    }

    /**
     * A wizard declared under an id of the wrong form is refused when asked for, naming the id
     *
     * @return void
     */
    public function testMalformedIdIsRefused(): void
    {
        $definitions = $this->definitions(['Test-Wizard' => self::VALID, 'test_wizard' => self::VALID]);

        try {
            $definitions->get('Test-Wizard');
            self::fail('A malformed id was answered.');
        } catch (InvalidDeclarationException $refusal) {
            self::assertSame(InvalidDeclarationException::REASON_WIZARD_ID, $refusal->getReason());
            self::assertStringContainsString('"Test-Wizard"', $refusal->getMessage());
        }
        self::assertSame('test_wizard', $definitions->get('test_wizard')->getId());
    }

    /**
     * Build the registry over declarations
     *
     * @param array<mixed> $declarations
     * @return WizardDefinitions
     */
    private function definitions(array $declarations): WizardDefinitions
    {
        return new WizardDefinitions(new WizardDefinitionFactoryFake(), $declarations);
    }
}
