<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Saving;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeIdInterface;
use Hryvinskyi\AdminSetupWizard\Api\SectionWriterInterface;
use Magento\Config\Model\ConfigFactory;

/**
 * Saves a section through a fresh configuration model, the one the configuration page's own save uses
 *
 * The model re-reads the configuration, skips a field the deployment configuration fixes, runs each field's backend
 * model, removes and writes the rows, re-reads the configuration again and announces the section's change, so every
 * rule and reaction of the configuration page applies. A website is handed over as the model's `website`, a store
 * view as its `store`, each by id, as the configuration page's form posts them.
 */
class SectionWriter implements SectionWriterInterface
{
    /**
     * The configuration model's data key that names a scope of each level below the default scope
     */
    private const SCOPE_KEYS = ['website' => 'website', 'store' => 'store'];

    /**
     * @param ConfigFactory $configFactory
     */
    public function __construct(
        private readonly ConfigFactory $configFactory
    ) {
    }

    /**
     * @inheritDoc
     */
    public function write(ScopeIdInterface $scope, string $section, array $groups): void
    {
        $data = ['section' => $section, 'groups' => $groups];
        $scopeKey = self::SCOPE_KEYS[$scope->getType()->value] ?? null;
        if ($scopeKey !== null) {
            $data[$scopeKey] = $scope->getId();
        }

        $this->configFactory->create(['data' => $data])->save();
    }
}
