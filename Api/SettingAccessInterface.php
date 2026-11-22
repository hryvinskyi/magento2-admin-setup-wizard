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
 * Whether the signed-in admin user may see and change a setting
 *
 * A module may join a wizard with a setting whose field sits in another section of the configuration page; the
 * wizard shows and saves it only for a user that section's access rule allows, as the configuration page would.
 *
 * @api
 */
interface SettingAccessInterface
{
    /**
     * Whether the user may open the configuration section the field stored under a config path sits in
     *
     * @param string $configPath
     * @return bool
     * @throws InvalidDeclarationException When the configuration page has no field stored under the path
     */
    public function isAllowed(string $configPath): bool;
}
