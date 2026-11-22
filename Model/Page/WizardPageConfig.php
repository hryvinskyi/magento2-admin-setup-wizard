<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Page;

use Hryvinskyi\AdminSetupWizard\Api\MergedContributionsInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardDefinitionsInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardPageConfigInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardSessionInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardStateInterface;
use Magento\Framework\Locale\ResolverInterface;

/**
 * Assembles the page configuration from the wizard's definition, its contributions, its state, the session document
 * and the locale the signed-in user works in
 *
 * The contributions are put together before anything is read, so a clash fails the page before the state is read. The
 * scope the page opens at is looked up among the state's scopes, which the wizard's reach has already narrowed.
 */
class WizardPageConfig implements WizardPageConfigInterface
{
    /**
     * @param WizardDefinitionsInterface $definitions
     * @param MergedContributionsInterface $contributions
     * @param WizardStateInterface $state
     * @param WizardSessionInterface $session
     * @param InitialScopeInterface $initialScope
     * @param ResolverInterface $localeResolver The admin user's interface locale in the admin area
     */
    public function __construct(
        private readonly WizardDefinitionsInterface $definitions,
        private readonly MergedContributionsInterface $contributions,
        private readonly WizardStateInterface $state,
        private readonly WizardSessionInterface $session,
        private readonly InitialScopeInterface $initialScope,
        private readonly ResolverInterface $localeResolver
    ) {
    }

    /**
     * @inheritDoc
     */
    public function forWizard(string $wizardId, mixed $website, mixed $store): array
    {
        $wizard = $this->definitions->get($wizardId);
        $merged = $this->contributions->forWizard($wizardId);
        $state = $this->state->forWizard($wizardId);
        $session = $this->session->describe($wizardId);

        return [
            'wizard' => [
                'id' => $wizard->getId(),
                'title' => (string) __($wizard->getTitle()),
                'breadcrumbs' => array_map(
                    static fn (string $place): string => (string) __($place),
                    $wizard->getBreadcrumbs()
                ),
                'icon' => $wizard->getIcon(),
                'reach' => $wizard->getReach()->value,
            ],
            'formKey' => $session['formKey'],
            'endpoints' => $session['endpoints'],
            'links' => $session['links'],
            'locale' => $this->localeResolver->getLocale(),
            'phrases' => $merged['phrases'] === [] ? (object) [] : $merged['phrases'],
            'plugins' => $merged['plugins'],
            'initialScope' => $this->initialScope->resolve($website, $store, $state['scopes']),
            'state' => $state,
            'extensions' => $merged['extensions'] === [] ? (object) [] : $merged['extensions'],
        ];
    }
}
