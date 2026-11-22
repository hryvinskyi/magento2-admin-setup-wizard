<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Page;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\WizardContributionInterface;

/**
 * The contributions modules register for each wizard's page
 */
interface ContributionsInterface
{
    /**
     * Get the contributions registered for a wizard
     *
     * @param string $wizardId
     * @return array<string, WizardContributionInterface> Keyed by the name each is registered under, in registration
     *     order; empty when none is registered
     * @throws InvalidDeclarationException When the wizard's contributions are not an array, or one of them is not a
     *     contribution
     */
    public function forWizard(string $wizardId): array;
}
