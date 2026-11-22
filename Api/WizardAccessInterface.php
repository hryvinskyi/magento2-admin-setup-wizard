<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;

/**
 * Whether the signed-in admin user may open a wizard at all
 *
 * Each wizard names its own access rule (WizardDefinitionInterface::getAclResource()); the wizard's page and endpoints
 * have no fixed rule of their own and ask here, per request, for the wizard the request names.
 *
 * @api
 */
interface WizardAccessInterface
{
    /**
     * Whether the user's role allows the wizard's access rule
     *
     * @param string $wizardId
     * @return bool
     * @throws UnknownWizardException When no wizard is declared under the id
     * @throws InvalidDeclarationException When the wizard's declaration cannot be used
     */
    public function isAllowed(string $wizardId): bool;
}
