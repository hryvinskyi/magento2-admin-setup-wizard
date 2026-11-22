<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Page;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\WizardContributionInterface;

/**
 * The contributions other modules add to the `contributions` argument in their global `etc/di.xml`
 *
 * Item name: the wizard id; item: an array whose items are contributions, named as each module likes. A wizard's
 * contributions are checked the first time they are asked for, and kept for the rest of the request: a registration
 * that is not an array, or an item that is not a contribution, fails that wizard alone, naming it and the item.
 */
class Contributions implements ContributionsInterface
{
    /**
     * @var array<string, array<string, WizardContributionInterface>>
     */
    private array $checked = [];

    /**
     * @param array<mixed> $contributions Each wizard's contributions keyed by name, keyed by wizard id
     */
    public function __construct(
        private readonly array $contributions = []
    ) {
    }

    /**
     * @inheritDoc
     */
    public function forWizard(string $wizardId): array
    {
        return $this->checked[$wizardId] ??= $this->check($wizardId, $this->contributions[$wizardId] ?? []);
    }

    /**
     * Check every contribution registered for a wizard
     *
     * @param string $wizardId
     * @param mixed $registered
     * @return array<string, WizardContributionInterface>
     * @throws InvalidDeclarationException
     */
    private function check(string $wizardId, mixed $registered): array
    {
        if (!is_array($registered)) {
            throw new InvalidDeclarationException(
                InvalidDeclarationException::REASON_CONTRIBUTION,
                sprintf(
                    'The contributions to the wizard "%s" are declared as something other than an array.',
                    $wizardId
                )
            );
        }
        $contributions = [];
        foreach ($registered as $name => $contribution) {
            if (!$contribution instanceof WizardContributionInterface) {
                throw new InvalidDeclarationException(
                    InvalidDeclarationException::REASON_CONTRIBUTION,
                    sprintf(
                        'The contribution "%s" to the wizard "%s" must implement %s.',
                        $name,
                        $wizardId,
                        WizardContributionInterface::class
                    )
                );
            }
            $contributions[(string) $name] = $contribution;
        }

        return $contributions;
    }
}
