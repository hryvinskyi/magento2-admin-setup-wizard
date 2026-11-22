<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Setting;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopedValuesInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeIdInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidSettingValueException;
use Hryvinskyi\AdminSetupWizard\Api\SettingFieldsInterface;
use Hryvinskyi\AdminSetupWizard\Model\Scope\ScopeId;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Fields\OnePathFields;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\NumberKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\ScopedValues;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingDescriptor;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingFieldsPool;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingKinds;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\PresentationFake;
use PHPUnit\Framework\TestCase;

/**
 * A setting is stored under its descriptor's one path unless a handler is registered for its wizard and key; a wrong
 * registration fails its own wizard alone
 */
class SettingFieldsPoolTest extends TestCase
{
    private const PATH = 'section/limits/batch_size';

    /**
     * The one-path handler stores under the descriptor's path, reaching the scopes its field shows at, with the value
     * its kind stores
     *
     * @return void
     */
    public function testOnePathHandlerStoresUnderTheDescriptorsPath(): void
    {
        $handler = $this->onePath();
        $setting = new SettingDescriptor('batch_size', self::PATH, 'number', 'basics', null, false, 1, 500);

        self::assertSame([self::PATH => ScopeType::Website], $handler->getReaches($setting));
        self::assertSame(
            [self::PATH => '60'],
            $handler->toFieldValues($setting, ' 60 ', new ScopeId('website:1'), $this->noValues())
        );
        $this->expectException(InvalidSettingValueException::class);
        $handler->toFieldValues($setting, '501', new ScopeId('default'), $this->noValues());
    }

    /**
     * A handler registered for a wizard and key answers for that pair only; every other setting gets the one-path one
     *
     * @return void
     */
    public function testRegisteredHandlerAnswersForItsWizardAndKey(): void
    {
        $onePath = $this->onePath();
        $own = $this->ownHandler();
        $pool = new SettingFieldsPool($onePath, ['test_wizard' => ['batch_size' => $own]]);

        self::assertSame($own, $pool->get('test_wizard', 'batch_size'));
        self::assertSame($onePath, $pool->get('test_wizard', 'other_key'));
        self::assertSame($onePath, $pool->get('other_wizard', 'batch_size'));
    }

    /**
     * An item that is not a handler, or a wizard's items that are not an array, fail that wizard alone, naming it
     *
     * @return void
     */
    public function testWrongRegistrationFailsOnlyItsWizard(): void
    {
        $onePath = $this->onePath();
        $pool = new SettingFieldsPool($onePath, [
            'test_wizard' => ['batch_size' => new \stdClass()],
            'other_wizard' => 'not handlers',
            'third_wizard' => ['batch_size' => $this->ownHandler()],
        ]);

        foreach (['test_wizard', 'other_wizard'] as $wizardId) {
            try {
                $pool->get($wizardId, 'batch_size');
                self::fail(sprintf('A wrong registration of "%s" was answered.', $wizardId));
            } catch (InvalidDeclarationException $refusal) {
                self::assertSame(InvalidDeclarationException::REASON_FIELDS_REGISTRATION, $refusal->getReason());
                self::assertStringContainsString(sprintf('"%s"', $wizardId), $refusal->getMessage());
            }
        }
        self::assertNotSame($onePath, $pool->get('third_wizard', 'batch_size'));
        self::assertSame($onePath, $pool->get('test_wizard', 'other_key'));
    }

    /**
     * The one-path handler over a website-only field and the number kind
     *
     * @return OnePathFields
     */
    private function onePath(): OnePathFields
    {
        return new OnePathFields(
            new SettingKinds(['number' => new NumberKind()]),
            new PresentationFake([self::PATH => PresentationFake::field('Batch size', ScopeType::Website)])
        );
    }

    /**
     * A handler that stores a setting under two paths
     *
     * @return SettingFieldsInterface
     */
    private function ownHandler(): SettingFieldsInterface
    {
        return new class implements SettingFieldsInterface {
            /**
             * @inheritDoc
             */
            public function getReaches(SettingDescriptorInterface $setting): array
            {
                return ['section/a/one' => ScopeType::Store, 'section/a/two' => ScopeType::Default];
            }

            /**
             * @inheritDoc
             */
            public function toFieldValues(
                SettingDescriptorInterface $setting,
                mixed $value,
                ScopeIdInterface $scope,
                ScopedValuesInterface $values
            ): array {
                return ['section/a/one' => 'one', 'section/a/two' => 'two'];
            }
        };
    }

    /**
     * Values over an empty tree
     *
     * @return ScopedValues
     */
    private function noValues(): ScopedValues
    {
        return new ScopedValues([], [], [], []);
    }
}
