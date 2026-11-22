<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Fake;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Data\WizardDefinitionInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardDefinitionFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardDefinition;

/**
 * Creates real wizard definitions without an object manager
 */
class WizardDefinitionFactoryFake implements WizardDefinitionFactoryInterface
{
    /**
     * @inheritDoc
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
    ): WizardDefinitionInterface {
        return new WizardDefinition(
            $id,
            $title,
            $breadcrumbs,
            $icon,
            $aclResource,
            $menuId,
            $configSection,
            $closeRoute,
            $reach
        );
    }
}
