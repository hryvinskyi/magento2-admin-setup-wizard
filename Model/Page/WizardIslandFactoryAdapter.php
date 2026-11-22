<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Page;

use Hryvinskyi\AdminUi\Api\Page\IslandInterface;

/**
 * Creates wizard islands through the factory Magento generates for WizardIsland
 */
class WizardIslandFactoryAdapter implements WizardIslandFactoryInterface
{
    /**
     * @param WizardIslandFactory $islandFactory
     */
    public function __construct(
        private readonly WizardIslandFactory $islandFactory
    ) {
    }

    /**
     * @inheritDoc
     */
    public function create(string $wizardId, mixed $website, mixed $store): IslandInterface
    {
        return $this->islandFactory->create(['wizardId' => $wizardId, 'website' => $website, 'store' => $store]);
    }
}
