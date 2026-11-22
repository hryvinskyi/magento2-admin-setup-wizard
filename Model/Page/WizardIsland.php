<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Page;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;
use Hryvinskyi\AdminSetupWizard\Api\MergedContributionsInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardPageConfigInterface;
use Hryvinskyi\AdminUi\Api\Page\IslandInterface;
use Magento\Framework\Exception\LocalizedException;

/**
 * One wizard's page at the scope a request names, as the admin page host prints it: the island
 * `admin-setup-wizard`, whose entry module is the frame's, whose modules and stylesheets are the wizard's merged
 * contributions (the frame's first), whose page part is the wizard's page configuration and whose two lines are the
 * frame's phrases
 *
 * It holds the request's wizard and scope, so each request creates its own (WizardIslandFactoryInterface). The
 * contributions are put together once, on the first part asked for, and reused by the others: the host asks for the
 * modules first, so a clash between contributions fails the page before the wizard's state is read.
 *
 * @phpstan-import-type Merged from MergedContributionsInterface
 * @phpstan-import-type JsonObject from IslandInterface
 */
class WizardIsland implements IslandInterface
{
    /**
     * The island's name: the root's `data-role` and the prefix of its loading line's and document's
     */
    public const NAME = 'admin-setup-wizard';

    /**
     * The frame's own class on the root, beside the kit's: every rule of the frame's stylesheet hangs from it
     */
    public const ROOT_CLASS = 'admin-setup-wizard';

    /**
     * The frame's entry module: it reads the page part of the document, loads the plug-ins and starts the frame
     */
    public const ENTRY_FILE_ID = 'Hryvinskyi_AdminSetupWizard::js/wizard/wizard.js';

    /**
     * The wizard's contributions put together, once asked for
     *
     * @var Merged|null
     */
    private ?array $merged = null;

    /**
     * @param WizardPageConfigInterface $pageConfig
     * @param MergedContributionsInterface $contributions
     * @param string $wizardId
     * @param mixed $website The `website` parameter as the request carried it
     * @param mixed $store The `store` parameter as the request carried it
     */
    public function __construct(
        private readonly WizardPageConfigInterface $pageConfig,
        private readonly MergedContributionsInterface $contributions,
        private readonly string $wizardId,
        private readonly mixed $website = null,
        private readonly mixed $store = null
    ) {
    }

    /**
     * @inheritDoc
     */
    public function getName(): string
    {
        return self::NAME;
    }

    /**
     * @inheritDoc
     */
    public function getRootClass(): string
    {
        return self::ROOT_CLASS;
    }

    /**
     * @inheritDoc
     */
    public function getEntry(): string
    {
        return self::ENTRY_FILE_ID;
    }

    /**
     * @inheritDoc
     *
     * @throws InvalidDeclarationException When the wizard's contributions are declared wrongly or clash
     */
    public function getImports(): array
    {
        return $this->merged()['imports'];
    }

    /**
     * @inheritDoc
     *
     * @throws InvalidDeclarationException When the wizard's contributions are declared wrongly or clash
     */
    public function getStyles(): array
    {
        return $this->merged()['styles'];
    }

    /**
     * Get the wizard's page configuration (WizardPageConfigInterface) as the page part of the island's document
     *
     * @return JsonObject
     * @throws InvalidDeclarationException When the wizard, its settings, draft items or contributions are declared
     *     wrongly, or the configuration holds something that is not JSON data
     * @throws UnknownWizardException When no wizard is declared under the id
     * @throws LocalizedException When no form key can be made
     */
    public function getConfig(): array
    {
        $config = $this->pageConfig->forWizard($this->wizardId, $this->website, $this->store);
        $this->assertJsonObject($config);

        return $config;
    }

    /**
     * @inheritDoc
     *
     * @throws InvalidDeclarationException When the wizard's contributions are declared wrongly or clash
     */
    public function getLoadingText(): string
    {
        return $this->merged()['phrases'][FrameContribution::LOADING_PHRASE] ?? '';
    }

    /**
     * @inheritDoc
     *
     * @throws InvalidDeclarationException When the wizard's contributions are declared wrongly or clash
     */
    public function getFailedText(): string
    {
        return $this->merged()['phrases'][FrameContribution::FAILED_PHRASE] ?? '';
    }

    /**
     * Put the wizard's contributions together, the first time they are asked for
     *
     * @return Merged
     * @throws InvalidDeclarationException
     * @phpstan-impure The phrases follow the locale active the first time it is called
     */
    private function merged(): array
    {
        return $this->merged ??= $this->contributions->forWizard($this->wizardId);
    }

    /**
     * Refuse a configuration that is not a JSON object of JSON data
     *
     * Its members are named, and below them sit only scalars, arrays and \stdClass objects.
     *
     * @param array<mixed> $config
     * @return void
     * @throws InvalidDeclarationException
     * @phpstan-assert JsonObject $config
     */
    private function assertJsonObject(array $config): void
    {
        foreach ($config as $key => $member) {
            if (!is_string($key)) {
                $this->refuse(sprintf('a member without a name (%d)', $key));
            }
            $this->assertJsonValue($member, 'page.' . $key);
        }
    }

    /**
     * Refuse a value that is not JSON data
     *
     * @param mixed $value
     * @param string $path Where the value sits, for the message
     * @return void
     * @throws InvalidDeclarationException
     */
    private function assertJsonValue(mixed $value, string $path): void
    {
        if ($value === null || is_scalar($value)) {
            return;
        }
        if (!is_array($value) && !$value instanceof \stdClass) {
            $this->refuse(sprintf('%s at %s', get_debug_type($value), $path));
        }
        foreach (is_array($value) ? $value : get_object_vars($value) as $key => $member) {
            $this->assertJsonValue($member, $path . '.' . $key);
        }
    }

    /**
     * Refuse the configuration
     *
     * @param string $problem What it holds that cannot be printed
     * @return never
     * @throws InvalidDeclarationException Always
     */
    private function refuse(string $problem): never
    {
        throw new InvalidDeclarationException(
            InvalidDeclarationException::REASON_CONTRIBUTION,
            sprintf(
                'The page configuration of the wizard "%s" holds %s; only JSON data is printed.',
                $this->wizardId,
                $problem
            )
        );
    }
}
