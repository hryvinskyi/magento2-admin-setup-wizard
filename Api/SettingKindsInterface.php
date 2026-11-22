<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;

/**
 * Finds the kind of a setting by its code
 *
 * This module registers `flag`, `choice`, `text`, `number` and `secret`; a module adds its own kind as an item of
 * the `kinds` argument of this module's implementation in its own global `etc/di.xml`, named after the kind's code.
 * An item is checked when its code is asked for, so a wrong one fails only the wizards that use it.
 *
 * @api
 */
interface SettingKindsInterface
{
    /**
     * Get the kind registered under a code
     *
     * @param string $code
     * @return SettingKindInterface
     * @throws InvalidDeclarationException When no kind is registered under the code, or the item registered there is
     *     not a kind of that code
     */
    public function get(string $code): SettingKindInterface;
}
