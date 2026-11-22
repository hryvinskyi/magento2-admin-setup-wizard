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
 * Creates the island of one wizard's page at the scope a request names; each request gets its own
 */
interface WizardIslandFactoryInterface
{
    /**
     * Create the island of a wizard's page
     *
     * Nothing is read yet: the wizard, its contributions and its state are read when the page host asks for them.
     *
     * @param string $wizardId
     * @param mixed $website The `website` parameter as the request carried it
     * @param mixed $store The `store` parameter as the request carried it
     * @return IslandInterface
     */
    public function create(string $wizardId, mixed $website, mixed $store): IslandInterface;
}
