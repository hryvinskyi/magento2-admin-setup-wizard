<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Integration;

use Hryvinskyi\AdminSetupWizard\Api\BuiltInDefaultsInterface;
use Hryvinskyi\AdminSetupWizard\Api\ConfigFieldLookupInterface;
use Hryvinskyi\AdminSetupWizard\Api\ConfigFieldPathInterface;
use Hryvinskyi\AdminSetupWizard\Api\ConfigGroupsBuilderInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\DraftItemsInterface;
use Hryvinskyi\AdminSetupWizard\Api\Http\JsonAnswerInterface;
use Hryvinskyi\AdminSetupWizard\Api\Http\JsonBodyInterface;
use Hryvinskyi\AdminSetupWizard\Api\Http\SaveRequestReaderInterface;
use Hryvinskyi\AdminSetupWizard\Api\MergedContributionsInterface;
use Hryvinskyi\AdminSetupWizard\Api\PatternTranslatorInterface;
use Hryvinskyi\AdminSetupWizard\Api\ScopedValuesFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Api\ScopedValuesReaderInterface;
use Hryvinskyi\AdminSetupWizard\Api\ScopeIdFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Api\ScopeTreeInterface;
use Hryvinskyi\AdminSetupWizard\Api\SectionWriterInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingAccessInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingDescriptorFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingDescriptorsInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingFieldsPoolInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingKindsInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingLocksInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingPresentationInterface;
use Hryvinskyi\AdminSetupWizard\Api\StoredSettingsInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardDefinitionFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardDefinitionsInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardPageConfigInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardAccessInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardSaverInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardSessionInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardStateInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardUrlsInterface;
use Hryvinskyi\AdminSetupWizard\Model\Page\ContributionsInterface;
use Hryvinskyi\AdminSetupWizard\Model\Page\InitialScopeInterface;
use Hryvinskyi\AdminSetupWizard\Model\Page\WizardIsland;
use Hryvinskyi\AdminSetupWizard\Model\Page\WizardIslandFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Model\Saving\ChangePlannerInterface;
use Magento\TestFramework\Fixture\AppArea;
use Magento\TestFramework\Helper\Bootstrap;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Every port of the module resolves through the real container, each factory port creates its value through the
 * factory Magento generates, and the shipped kinds are registered; resolved in the admin area, where wizards run
 */
#[AppArea('adminhtml')]
class PortsResolveTest extends TestCase
{
    /**
     * A port resolves to an implementation of itself
     *
     * @param class-string $port
     * @return void
     */
    #[DataProvider('ports')]
    public function testPortResolves(string $port): void
    {
        self::assertInstanceOf($port, Bootstrap::getObjectManager()->get($port));
    }

    /**
     * Every port the module publishes
     *
     * @return array<string, array{class-string}>
     */
    public static function ports(): array
    {
        $ports = [
            WizardDefinitionsInterface::class,
            WizardDefinitionFactoryInterface::class,
            ScopeIdFactoryInterface::class,
            ScopeTreeInterface::class,
            SettingDescriptorsInterface::class,
            SettingDescriptorFactoryInterface::class,
            SettingKindsInterface::class,
            SettingFieldsPoolInterface::class,
            SettingPresentationInterface::class,
            ConfigFieldLookupInterface::class,
            BuiltInDefaultsInterface::class,
            StoredSettingsInterface::class,
            SettingLocksInterface::class,
            ScopedValuesReaderInterface::class,
            ScopedValuesFactoryInterface::class,
            PatternTranslatorInterface::class,
            SettingAccessInterface::class,
            WizardStateInterface::class,
            WizardAccessInterface::class,
            WizardSaverInterface::class,
            ChangePlannerInterface::class,
            SectionWriterInterface::class,
            ConfigGroupsBuilderInterface::class,
            ConfigFieldPathInterface::class,
            DraftItemsInterface::class,
            WizardSessionInterface::class,
            WizardUrlsInterface::class,
            JsonAnswerInterface::class,
            JsonBodyInterface::class,
            SaveRequestReaderInterface::class,
            MergedContributionsInterface::class,
            ContributionsInterface::class,
            InitialScopeInterface::class,
            WizardPageConfigInterface::class,
            WizardIslandFactoryInterface::class,
        ];

        return array_combine($ports, array_map(static fn (string $port): array => [$port], $ports));
    }

    /**
     * Each factory port creates its value, a null left out keeping the value's own default
     *
     * @return void
     */
    public function testFactoryPortsCreateTheirValues(): void
    {
        $definition = $this->service(WizardDefinitionFactoryInterface::class)->create(
            'test_wizard',
            'Set up the test feature',
            ['Stores'],
            '',
            'Magento_Backend::admin',
            'Magento_Backend::stores',
            'general',
            'adminhtml/dashboard/index',
            ScopeType::Website
        );
        self::assertSame(ScopeType::Website, $definition->getReach());
        self::assertSame(['Stores'], $definition->getBreadcrumbs());

        $scopeId = $this->service(ScopeIdFactoryInterface::class)->create('store:1');
        self::assertSame(ScopeType::Store, $scopeId->getType());
        self::assertSame('store:1', $scopeId->toString());

        $descriptors = $this->service(SettingDescriptorFactoryInterface::class);
        $plain = $descriptors->create('store_name', 'general/store_information/name', 'text', 'identity');
        self::assertNull($plain->getPattern());
        self::assertNull($plain->getMin());
        self::assertNull($plain->getMax());
        self::assertFalse($plain->isCaseInsensitive());
        $bounded = $descriptors->create(
            'lifetime',
            'web/cookie/cookie_lifetime',
            'number',
            'cookies',
            '/^\d+$/D',
            true,
            0,
            9
        );
        self::assertSame('/^\d+$/D', $bounded->getPattern());
        self::assertSame([0, 9], [$bounded->getMin(), $bounded->getMax()]);
        self::assertTrue($bounded->isCaseInsensitive());

        $values = $this->service(ScopedValuesFactoryInterface::class)->create(
            [['id' => 'default', 'type' => 'default', 'name' => 'Default Config', 'code' => '', 'parent' => null]],
            ['general/store_information/name' => ['default' => 'Shop']],
            [],
            []
        );
        self::assertSame('Shop', $values->getEffective('general/store_information/name', ScopeType::Store, 'default'));

        $islands = $this->service(WizardIslandFactoryInterface::class);
        $island = $islands->create('test_wizard', '1', null);
        self::assertInstanceOf(WizardIsland::class, $island);
        self::assertSame('admin-setup-wizard', $island->getName());
        self::assertNotSame($island, $islands->create('test_wizard', '1', null), 'each request gets its own island');
    }

    /**
     * The five kinds this module ships are registered under their codes
     *
     * @return void
     */
    public function testShippedKindsAreRegistered(): void
    {
        $kinds = $this->service(SettingKindsInterface::class);

        foreach (['flag', 'choice', 'text', 'number', 'secret'] as $code) {
            self::assertSame($code, $kinds->get($code)->getCode());
        }
    }

    /**
     * Get a service from the container
     *
     * @template T of object
     * @param class-string<T> $type
     * @return T
     */
    private function service(string $type): object
    {
        $service = Bootstrap::getObjectManager()->get($type);
        self::assertInstanceOf($type, $service);

        return $service;
    }
}
