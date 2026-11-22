<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Fake;

use Magento\Framework\AuthorizationInterface;

/**
 * Allows every access rule except those given, and notes each rule it was asked about
 */
class AuthorizationFake implements AuthorizationInterface
{
    /**
     * @var list<string>
     */
    public array $asked = [];

    /**
     * @param list<string> $denied
     */
    public function __construct(
        private readonly array $denied = []
    ) {
    }

    /**
     * @inheritDoc
     */
    public function isAllowed($resource, $privilege = null)
    {
        $this->asked[] = (string) $resource;

        return !in_array($resource, $this->denied, true);
    }
}
