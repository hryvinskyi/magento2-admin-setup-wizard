<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Fake;

use Magento\Framework\View\Asset\Repository;

/**
 * Gives every file id the address the backend theme's static content in English publishes it under
 */
class StaticAssets extends Repository
{
    /**
     * Where the backend theme's static content in English is published
     */
    public const BASE = 'https://static.test/adminhtml/Magento/backend/en_US/';

    /**
     * The parent's collaborators are not needed: every address is built here
     */
    public function __construct()
    {
    }

    /**
     * @inheritDoc
     */
    public function getUrl($fileId)
    {
        return self::BASE . str_replace('::', '/', (string) $fileId);
    }
}
