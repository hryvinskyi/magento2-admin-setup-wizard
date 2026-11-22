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
 * Finds how a wizard's setting is stored
 *
 * Every setting is stored under its descriptor's one path unless a module registers a handler of its own for it: an
 * item of the `fields` argument of this module's implementation in its own global `etc/di.xml`, grouped under the
 * wizard id, then named after the setting key.
 *
 * @api
 */
interface SettingFieldsPoolInterface
{
    /**
     * Get how a wizard's setting is stored
     *
     * @param string $wizardId
     * @param string $key
     * @return SettingFieldsInterface The handler registered for the setting, else the one-path handler
     * @throws InvalidDeclarationException When the item registered for the setting is not a handler, or the wizard's
     *     items are not an array
     */
    public function get(string $wizardId, string $key): SettingFieldsInterface;
}
