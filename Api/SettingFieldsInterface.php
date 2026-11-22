<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopedValuesInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeIdInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidSettingValueException;

/**
 * How a setting is stored: the config paths it is stored under, and the value each path's configuration page field
 * is given
 *
 * Most settings are stored under the one path their descriptor names; a setting whose value spreads over several
 * paths has a handler of its own (SettingFieldsPoolInterface).
 *
 * @api
 */
interface SettingFieldsInterface
{
    /**
     * Get the config paths a setting is stored under, with the reach of each
     *
     * @param SettingDescriptorInterface $setting
     * @return array<string, ScopeType> Keyed by config path
     * @throws InvalidDeclarationException When a path has no field on the configuration page
     */
    public function getReaches(SettingDescriptorInterface $setting): array;

    /**
     * Turn a value the browser sent for a scope into what each path's field is given
     *
     * @param SettingDescriptorInterface $setting
     * @param mixed $value The value as the browser sent it, of whatever type the request carried
     * @param ScopeIdInterface $scope The scope the value is saved at
     * @param ScopedValuesInterface $values What is stored, shipped and fixed for the setting's paths
     * @return array<string, string|list<string>> Keyed by config path, one entry per path of the setting
     * @throws InvalidSettingValueException When the value is not one the setting takes
     * @throws InvalidDeclarationException When the setting names a kind no module registered
     */
    public function toFieldValues(
        SettingDescriptorInterface $setting,
        mixed $value,
        ScopeIdInterface $scope,
        ScopedValuesInterface $values
    ): array;
}
