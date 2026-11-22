<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Data\WizardDefinitionInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;

/**
 * The wizards modules declare, each found by its id
 *
 * A module declares a wizard as data in its own global `etc/di.xml`: an item of the `definitions` argument of this
 * module's implementation, named after the wizard id. A declaration is checked when its wizard is asked for, so a
 * wrong one never stops another wizard from opening.
 *
 * @api
 */
interface WizardDefinitionsInterface
{
    /**
     * Get the wizard declared under an id
     *
     * @param string $wizardId
     * @return WizardDefinitionInterface
     * @throws UnknownWizardException When no wizard is declared under the id
     * @throws InvalidDeclarationException When the wizard's declaration cannot be used
     */
    public function get(string $wizardId): WizardDefinitionInterface;

    /**
     * Whether a wizard is declared under an id, whether or not its declaration can be used
     *
     * @param string $wizardId
     * @return bool
     */
    public function has(string $wizardId): bool;
}
