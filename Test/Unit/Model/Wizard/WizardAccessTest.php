<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Wizard;

use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardAccess;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardDefinitions;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\AuthorizationFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\WizardDefinitionFactoryFake;
use PHPUnit\Framework\TestCase;

/**
 * A wizard is open to a user exactly when the user's role allows the access rule its own definition names; each
 * wizard is asked about its own rule, and a wizard nobody declared is unknown
 */
class WizardAccessTest extends TestCase
{
    /**
     * Two wizards with different rules: the one whose rule is denied is closed, the other open
     *
     * @return void
     */
    public function testEachWizardIsDecidedByItsOwnRule(): void
    {
        $authorization = new AuthorizationFake(['Magento_Backend::closed']);
        $definition = [
            'title' => 'Set up the test feature',
            'menu_id' => 'Magento_Backend::stores',
            'config_section' => 'test_section',
            'close_route' => 'adminhtml/dashboard/index',
        ];
        $access = new WizardAccess(new WizardDefinitions(new WizardDefinitionFactoryFake(), [
            'test_wizard' => $definition + ['acl_resource' => 'Magento_Backend::open'],
            'other_wizard' => $definition + ['acl_resource' => 'Magento_Backend::closed'],
        ]), $authorization);

        self::assertTrue($access->isAllowed('test_wizard'));
        self::assertFalse($access->isAllowed('other_wizard'));
        self::assertSame(['Magento_Backend::open', 'Magento_Backend::closed'], $authorization->asked);

        $this->expectException(UnknownWizardException::class);
        $access->isAllowed('missing_wizard');
    }
}
