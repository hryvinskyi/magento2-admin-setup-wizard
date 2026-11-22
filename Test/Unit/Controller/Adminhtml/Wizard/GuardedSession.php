<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Controller\Adminhtml\Wizard;

use Hryvinskyi\AdminSetupWizard\Controller\Adminhtml\Wizard\Session;

/**
 * The session endpoint with the admin's access check exposed, as the admin asks it before the action runs
 */
class GuardedSession extends Session
{
    /**
     * Ask whether the action is allowed
     *
     * @return bool
     */
    public function allowed(): bool
    {
        return $this->_isAllowed();
    }
}
