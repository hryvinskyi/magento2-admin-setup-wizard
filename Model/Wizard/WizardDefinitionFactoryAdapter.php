<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Wizard;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Data\WizardDefinitionInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\WizardDefinitionInterfaceFactory;
use Hryvinskyi\AdminSetupWizard\Api\WizardDefinitionFactoryInterface;

/**
 * Creates wizard definitions through the factory Magento generates for WizardDefinitionInterface
 */
class WizardDefinitionFactoryAdapter implements WizardDefinitionFactoryInterface
{
    /**
     * @param WizardDefinitionInterfaceFactory $definitionFactory
     */
    public function __construct(
        private readonly WizardDefinitionInterfaceFactory $definitionFactory
    ) {
    }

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
        return $this->definitionFactory->create([
            'id' => $id,
            'title' => $title,
            'breadcrumbs' => $breadcrumbs,
            'icon' => $icon,
            'aclResource' => $aclResource,
            'menuId' => $menuId,
            'configSection' => $configSection,
            'closeRoute' => $closeRoute,
            'reach' => $reach,
        ]);
    }
}
