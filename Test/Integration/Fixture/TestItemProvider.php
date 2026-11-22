<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture;

use Hryvinskyi\AdminSetupWizard\Api\DraftItemProviderInterface;

/**
 * The draft item `test_item`: one row, under the dashboard's access rule, whose one endpoint is the dashboard, an admin
 * page every installation has, so its address can be followed
 */
class TestItemProvider implements DraftItemProviderInterface
{
    /**
     * The item's access rule
     */
    public const RULE = 'Magento_Backend::dashboard';

    /**
     * @inheritDoc
     */
    public function getId(): string
    {
        return 'test_item';
    }

    /**
     * @inheritDoc
     */
    public function getAclResource(): string
    {
        return self::RULE;
    }

    /**
     * @inheritDoc
     */
    public function getEndpoints(): array
    {
        return ['open' => 'adminhtml/dashboard/index'];
    }

    /**
     * @inheritDoc
     */
    public function state(): array
    {
        return ['rows' => [['code' => 'one', 'enabled' => true]]];
    }
}
