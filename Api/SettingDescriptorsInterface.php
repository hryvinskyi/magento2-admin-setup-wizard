<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownSettingException;

/**
 * The settings each wizard edits, as the modules that contribute to it declared them
 *
 * A module declares settings as data in its own global `etc/di.xml`: items of the `descriptors` argument of this
 * module's implementation, grouped under the wizard id, then named after the setting key. A wizard's settings are
 * checked when that wizard's settings are asked for, so a wrong one never reaches another wizard.
 *
 * @api
 */
interface SettingDescriptorsInterface
{
    /**
     * Get every setting a wizard edits
     *
     * @param string $wizardId
     * @return list<SettingDescriptorInterface> In declaration order; empty when none is declared for the wizard
     * @throws InvalidDeclarationException When one of the wizard's settings cannot be used
     */
    public function forWizard(string $wizardId): array;

    /**
     * Get one setting of a wizard
     *
     * @param string $wizardId
     * @param string $key
     * @return SettingDescriptorInterface
     * @throws UnknownSettingException When the wizard has no setting under the key
     * @throws InvalidDeclarationException When one of the wizard's settings cannot be used
     */
    public function get(string $wizardId, string $key): SettingDescriptorInterface;
}
