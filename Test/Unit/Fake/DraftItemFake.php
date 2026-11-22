<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Fake;

use Hryvinskyi\AdminSetupWizard\Api\DraftItemProviderInterface;

/**
 * A draft item with the id, access rule, endpoints and slice given, or one whose slice fails with the failure given
 */
class DraftItemFake implements DraftItemProviderInterface
{
    /**
     * @param string $id
     * @param string $aclResource
     * @param array<string, string> $endpoints
     * @param array<string, mixed> $state
     * @param \Throwable|null $failure Thrown when the slice is asked for
     */
    public function __construct(
        private readonly string $id,
        private readonly string $aclResource = 'Magento_Backend::admin',
        private readonly array $endpoints = [],
        private readonly array $state = [],
        private readonly ?\Throwable $failure = null
    ) {
    }

    /**
     * @inheritDoc
     */
    public function getId(): string
    {
        return $this->id;
    }

    /**
     * @inheritDoc
     */
    public function getAclResource(): string
    {
        return $this->aclResource;
    }

    /**
     * @inheritDoc
     */
    public function getEndpoints(): array
    {
        return $this->endpoints;
    }

    /**
     * @inheritDoc
     */
    public function state(): array
    {
        if ($this->failure !== null) {
            throw $this->failure;
        }

        return $this->state;
    }
}
