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
 * The draft items step plug-ins register for each wizard
 *
 * A module registers a DraftItemProviderInterface as an item of the `draftItems` argument of this module's
 * implementation in its own global `etc/di.xml`, grouped under the wizard id, then named after the item id. A wizard's
 * items are checked when that wizard's items are asked for, so a wrong registration never reaches another wizard.
 *
 * @api
 */
interface DraftItemsInterface
{
    /**
     * Get the items of a wizard the signed-in admin user may see and save
     *
     * @param string $wizardId
     * @return array<string, DraftItemProviderInterface> Keyed by item id, in registration order; items whose access
     *     rule the user lacks are left out
     * @throws InvalidDeclarationException When one of the wizard's items is registered wrongly: not a provider, under
     *     another name than its id, or with an id or an access rule that cannot be used
     */
    public function allowedForWizard(string $wizardId): array;
}
