<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Fake;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\ScopeTreeInterface;

/**
 * Answers the scopes given, keeping those a reach offers
 *
 * @phpstan-import-type Scope from ScopeTreeInterface
 */
class ScopeTreeFake implements ScopeTreeInterface
{
    /**
     * @param list<Scope> $scopes In tree order
     */
    public function __construct(
        private readonly array $scopes
    ) {
    }

    /**
     * @inheritDoc
     */
    public function forReach(ScopeType $reach): array
    {
        return array_values(array_filter(
            $this->scopes,
            static fn (array $scope): bool => $reach->reaches(ScopeType::from($scope['type']))
        ));
    }
}
