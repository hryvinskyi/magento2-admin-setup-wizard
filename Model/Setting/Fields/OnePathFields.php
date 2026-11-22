<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Setting\Fields;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopedValuesInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeIdInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingFieldsInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingKindsInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingPresentationInterface;

/**
 * Stores a setting under the one path its descriptor names, reaching the scopes its configuration page field shows
 * at, given the value its kind stores
 *
 * A secret is given as the new plain text, which the field's own save rules encrypt, as on the configuration page.
 */
class OnePathFields implements SettingFieldsInterface
{
    /**
     * @param SettingKindsInterface $kinds
     * @param SettingPresentationInterface $presentation
     */
    public function __construct(
        private readonly SettingKindsInterface $kinds,
        private readonly SettingPresentationInterface $presentation
    ) {
    }

    /**
     * @inheritDoc
     */
    public function getReaches(SettingDescriptorInterface $setting): array
    {
        $path = $setting->getPath();

        return [$path => $this->presentation->present($path)['reach']];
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
        return [$setting->getPath() => $this->kinds->get($setting->getKind())->toStored($setting, $value)];
    }
}
