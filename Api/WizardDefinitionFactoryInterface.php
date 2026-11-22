<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Data\WizardDefinitionInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;

/**
 * Creates wizard definitions; the wizard registry builds every definition through it
 *
 * @api
 */
interface WizardDefinitionFactoryInterface
{
    /**
     * Create a wizard definition
     *
     * @param string $id
     * @param string $title A source phrase
     * @param list<string> $breadcrumbs Source phrases, outermost first
     * @param string $icon
     * @param string $aclResource
     * @param string $menuId
     * @param string $configSection
     * @param string $closeRoute
     * @param ScopeType $reach
     * @return WizardDefinitionInterface
     * @throws InvalidDeclarationException When a value breaks a rule WizardDefinitionInterface states
     */
    public function create(
        string $id,
        string $title,
        array $breadcrumbs,
        string $icon,
        string $aclResource,
        string $menuId,
        string $configSection,
        string $closeRoute,
        ScopeType $reach
    ): WizardDefinitionInterface;
}
