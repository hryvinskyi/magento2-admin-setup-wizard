<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Page;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;
use Hryvinskyi\AdminSetupWizard\Api\WizardContributionInterface;
use Hryvinskyi\AdminSetupWizard\Model\Page\WizardPageConfig;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ContractPage;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ContributionFake;
use PHPUnit\Framework\TestCase;

/**
 * The page configuration carries the definition's id, translated title, icon and reach, the session document as it
 * is, the signed-in user's locale, the wizard's contributions put together, the state, and the scope the request
 * names within the wizard's reach; it is the document the browser's code that starts the frame is held to
 */
class WizardPageConfigTest extends TestCase
{
    private const CONTRACT = __DIR__ . '/../../../_contract/page-config.json';

    /**
     * Wizards whose state was read, in order
     *
     * @var list<string>
     */
    private array $stateRead = [];

    /**
     * The page configuration of a store-reach wizard with a plug-in, a draft item and extension data, opened from a
     * website's configuration page, is exactly the document the browser is held to
     *
     * @return void
     */
    public function testPageConfigurationIsTheContractDocument(): void
    {
        $config = $this->pageConfig()->forWizard('test_wizard', '1', null);

        $contract = file_get_contents(self::CONTRACT);
        self::assertIsString($contract);
        self::assertSame(
            json_encode(json_decode($contract, false, 512, JSON_THROW_ON_ERROR), JSON_THROW_ON_ERROR),
            json_encode($config, JSON_THROW_ON_ERROR)
        );
    }

    /**
     * Without phrases or extension data the maps are empty objects, and without scope parameters the page opens at
     * the default scope
     *
     * @return void
     */
    public function testEmptyMapsAreObjectsAndTheDefaultScopeIsTheFallback(): void
    {
        $config = $this->pageConfig([], new ContributionFake())->forWizard('other_wizard', null, null);

        self::assertSame('{"a":{},"b":{}}', json_encode(['a' => $config['phrases'], 'b' => $config['extensions']]));
        self::assertSame([], $config['plugins']);
        self::assertSame('default', $config['initialScope']);
        self::assertSame([
            'id' => 'other_wizard',
            'title' => 'Set up the test feature',
            'breadcrumbs' => ['Stores', 'Test feature', 'Setup'],
            'icon' => 'sliders',
            'reach' => 'default',
        ], $config['wizard']);
    }

    /**
     * A store view the address names outside the wizard's reach opens the default scope
     *
     * @return void
     */
    public function testScopeOutsideTheReachOpensAtTheDefaultScope(): void
    {
        self::assertSame('default', $this->pageConfig()->forWizard('other_wizard', '1', '1')['initialScope']);
        self::assertSame('store:1', $this->pageConfig()->forWizard('test_wizard', '1', '1')['initialScope']);
    }

    /**
     * A clash fails the page before the state is read, and the other wizard's page is still built
     *
     * @return void
     */
    public function testClashFailsThatWizardsPageAlone(): void
    {
        $pageConfig = $this->pageConfig([
            'test_wizard' => [
                'a' => new ContributionFake(['test.close' => 'Close']),
                'b' => new ContributionFake(['test.close' => 'Shut']),
            ],
            'other_wizard' => ['other' => new ContributionFake(['other.title' => 'Other'])],
        ]);

        try {
            $pageConfig->forWizard('test_wizard', null, null);
            self::fail('The page of a wizard whose contributions clash was built.');
        } catch (InvalidDeclarationException $clash) {
            self::assertSame(InvalidDeclarationException::REASON_CONTRIBUTION_CLASH, $clash->getReason());
        }
        self::assertSame([], $this->stateRead);

        $phrases = $pageConfig->forWizard('other_wizard', null, null)['phrases'];
        self::assertIsArray($phrases);
        self::assertSame('Other', $phrases['other.title']);
        self::assertSame(['other_wizard'], $this->stateRead);
    }

    /**
     * A wizard nobody declared has no page
     *
     * @return void
     */
    public function testUnknownWizardHasNoPage(): void
    {
        $this->expectException(UnknownWizardException::class);

        $this->pageConfig()->forWizard('missing_wizard', null, null);
    }

    /**
     * Build the page configuration over the contributions given and the contract fixture's other parts, noting each
     * wizard the state is read for
     *
     * @param array<mixed>|null $contributions Null for the contract's
     * @param WizardContributionInterface|null $frame Null for the contract's
     * @return WizardPageConfig
     */
    private function pageConfig(
        ?array $contributions = null,
        ?WizardContributionInterface $frame = null
    ): WizardPageConfig {
        return (new ContractPage())->pageConfig($contributions, $frame, function (string $wizardId): void {
            $this->stateRead[] = $wizardId;
        });
    }
}
