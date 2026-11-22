<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Controller\Adminhtml\Wizard;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidWizardRequestException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;
use Hryvinskyi\AdminSetupWizard\Api\WizardAccessInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardSaverInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardSessionInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardStateInterface;
use Hryvinskyi\AdminSetupWizard\Controller\Adminhtml\Wizard\Save;
use Hryvinskyi\AdminSetupWizard\Controller\Adminhtml\Wizard\Session;
use Hryvinskyi\AdminSetupWizard\Model\Http\JsonAnswer;
use Hryvinskyi\AdminSetupWizard\Model\Http\JsonBody;
use Hryvinskyi\AdminSetupWizard\Model\Http\SaveRequestReader;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\RecordingLogger;
use Magento\Backend\App\Action\Context;
use Magento\Framework\App\RequestContentInterface;
use Magento\Framework\Controller\Result\Json;
use Magento\Framework\Controller\Result\JsonFactory;
use Magento\Framework\Exception\NotFoundException;
use Magento\Framework\Serialize\Serializer\Json as JsonSerializer;
use PHPUnit\Framework\TestCase;

/**
 * Each endpoint reads the wizard id from its request, hands the request to its use case for that wizard and answers
 * with what it returns; a request refused whole answers 400 with the reason and reaches nothing further; anything else
 * is logged and answers 500 `{"error": "error"}`, never the exception's own message. Whether the action is allowed is
 * the named wizard's own rule; an id no wizard is declared under is not found
 */
class WizardEndpointsTest extends TestCase
{
    /**
     * What the endpoints logged
     *
     * @var RecordingLogger
     */
    private RecordingLogger $logger;

    /**
     * What each endpoint answered: the status code set, if any, and the data
     *
     * @var list<array{code: int|null, data: mixed}>
     */
    private array $answers = [];

    /**
     * What each use case was asked
     *
     * @var list<mixed>
     */
    private array $calls = [];

    /**
     * Start every test with nothing logged
     *
     * @return void
     */
    protected function setUp(): void
    {
        $this->logger = new RecordingLogger();
    }

    /**
     * The changes go to the saver for the wizard the request names, and the answer carries its results and that
     * wizard's state read after the save
     *
     * @return void
     */
    public function testSaveDelegatesAndAnswersResultsAndState(): void
    {
        $change = ['scope' => 'default', 'key' => 'enabled', 'op' => 'set', 'value' => true];
        $result = ['scope' => 'default', 'key' => 'enabled', 'status' => 'saved'];

        $this->save((string) json_encode(['changes' => [$change]]), [$result])->execute();

        self::assertSame([['save', 'test_wizard', [$change]], ['state', 'test_wizard']], $this->calls);
        self::assertSame(
            [['code' => null, 'data' => ['results' => [$result], 'state' => $this->state()]]],
            $this->answers
        );
    }

    /**
     * A body without a list of changes, or a request the saver refuses, answers 400 with the reason and no state
     *
     * @return void
     */
    public function testSaveRefusalAnswers400WithTheReason(): void
    {
        $this->save('{"changes":"all"}', [])->execute();
        $refusal = new InvalidWizardRequestException('unknown_scope', 'The scope store:99 does not exist.');
        $this->save('{"changes":[{"scope":"store:99"}]}', $refusal)->execute();

        self::assertSame([['save', 'test_wizard', [['scope' => 'store:99']]]], $this->calls);
        self::assertSame([
            ['code' => 400, 'data' => ['error' => 'changes']],
            ['code' => 400, 'data' => ['error' => 'unknown_scope']],
        ], $this->answers);
        self::assertSame([], $this->logger->records);
    }

    /**
     * A save that fails for any other reason answers 500 without the exception's words, and the failure is logged
     * with the endpoint
     *
     * @return void
     */
    public function testSaveFailureAnswers500AndIsLogged(): void
    {
        $this->save('{"changes":[]}', new \RuntimeException('SQLSTATE[HY000]: database gone'))->execute();

        $this->assertFailedAndLogged('save');
    }

    /**
     * The session endpoint answers with what the session use case describes for the wizard the request names; a
     * failure answers 500 and is logged
     *
     * @return void
     */
    public function testSessionAnswersTheWizardsSession(): void
    {
        $described = [
            'formKey' => 'new-key',
            'endpoints' => ['save' => 's', 'session' => 'n', 'items' => (object) []],
            'links' => ['advanced' => ['default' => 'a'], 'close' => ['default' => 'c']],
        ];

        $this->session($described)->execute();
        self::assertSame([['code' => null, 'data' => $described]], $this->answers);
        self::assertSame([['describe', 'test_wizard']], $this->calls);

        $this->answers = [];
        $this->session(new \RuntimeException('no session storage'))->execute();
        $this->assertFailedAndLogged('session');
    }

    /**
     * The action is allowed exactly when the wizard the request names allows the user; an undeclared id is not found
     *
     * @return void
     */
    public function testAccessIsTheNamedWizardsOwnRule(): void
    {
        self::assertTrue($this->guarded('test_wizard')->allowed());
        self::assertFalse($this->guarded('closed_wizard')->allowed());

        $this->expectException(NotFoundException::class);
        $this->guarded('missing_wizard')->allowed();
    }

    /**
     * Assert the one answer is a 500 with the generic reason, and the failure was logged with its endpoint
     *
     * @param string $endpoint
     * @return void
     */
    private function assertFailedAndLogged(string $endpoint): void
    {
        self::assertSame([['code' => 500, 'data' => ['error' => 'error']]], $this->answers);
        self::assertCount(1, $this->logger->records);
        self::assertSame($endpoint, $this->logger->records[0]['context']['endpoint'] ?? null);
        self::assertInstanceOf(\Throwable::class, $this->logger->records[0]['context']['exception'] ?? null);
    }

    /**
     * The save endpoint over a request with the body given and a saver that answers or throws as given
     *
     * @param string $body
     * @param list<array<string, string>>|\Throwable $outcome
     * @return Save
     */
    private function save(string $body, array|\Throwable $outcome): Save
    {
        $saver = $this->createMock(WizardSaverInterface::class);
        $saver->method('save')->willReturnCallback(function (string $wizardId, array $changes) use ($outcome): array {
            $this->calls[] = ['save', $wizardId, $changes];
            if ($outcome instanceof \Throwable) {
                throw $outcome;
            }

            return $outcome;
        });
        $state = $this->createMock(WizardStateInterface::class);
        $state->method('forWizard')->willReturnCallback(function (string $wizardId): array {
            $this->calls[] = ['state', $wizardId];

            return $this->state();
        });

        return new Save(
            $this->context($this->request($body)),
            $this->access(),
            new SaveRequestReader(new JsonBody(new JsonSerializer())),
            $saver,
            $state,
            $this->jsonAnswer()
        );
    }

    /**
     * The session endpoint over a session use case that describes or throws as given
     *
     * @param array<string, mixed>|\Throwable $outcome
     * @return Session
     */
    private function session(array|\Throwable $outcome): Session
    {
        $session = $this->createMock(WizardSessionInterface::class);
        $session->method('describe')->willReturnCallback(function (string $wizardId) use ($outcome): array {
            $this->calls[] = ['describe', $wizardId];
            if ($outcome instanceof \Throwable) {
                throw $outcome;
            }

            return $outcome;
        });

        return new Session($this->context($this->request()), $this->access(), $session, $this->jsonAnswer());
    }

    /**
     * The session endpoint for a wizard id, with its access check exposed
     *
     * @param string $wizardId
     * @return GuardedSession
     */
    private function guarded(string $wizardId): GuardedSession
    {
        return new GuardedSession(
            $this->context($this->request('', $wizardId)),
            $this->access(),
            $this->createMock(WizardSessionInterface::class),
            $this->jsonAnswer()
        );
    }

    /**
     * An access rule that opens `test_wizard`, closes `closed_wizard` and knows no other wizard
     *
     * @return WizardAccessInterface
     */
    private function access(): WizardAccessInterface
    {
        return new class implements WizardAccessInterface {
            /**
             * @inheritDoc
             */
            public function isAllowed(string $wizardId): bool
            {
                if (!in_array($wizardId, ['test_wizard', 'closed_wizard'], true)) {
                    throw new UnknownWizardException($wizardId);
                }

                return $wizardId === 'test_wizard';
            }
        };
    }

    /**
     * The real JSON answer over the recording factory and logger
     *
     * @return JsonAnswer
     */
    private function jsonAnswer(): JsonAnswer
    {
        return new JsonAnswer($this->jsonFactory(), $this->logger);
    }

    /**
     * A request with a body, naming a wizard by its `id` parameter
     *
     * @param string $content
     * @param string $wizardId
     * @return RequestContentInterface
     */
    private function request(string $content = '', string $wizardId = 'test_wizard'): RequestContentInterface
    {
        $request = $this->createMock(RequestContentInterface::class);
        $request->method('getContent')->willReturn($content);
        $request->method('getParam')->willReturnCallback(
            static fn (string $key, mixed $default = null): mixed => $key === 'id' ? $wizardId : $default
        );

        return $request;
    }

    /**
     * An admin action context carrying the request
     *
     * @param RequestContentInterface $request
     * @return Context
     */
    private function context(RequestContentInterface $request): Context
    {
        $context = $this->createMock(Context::class);
        $context->method('getRequest')->willReturn($request);

        return $context;
    }

    /**
     * A JSON result factory whose results record what they are given
     *
     * @return JsonFactory
     */
    private function jsonFactory(): JsonFactory
    {
        $factory = $this->createMock(JsonFactory::class);
        $factory->method('create')->willReturnCallback(function (): Json {
            $code = null;
            $json = $this->createMock(Json::class);
            $json->method('setHttpResponseCode')->willReturnCallback(
                static function (int $status) use (&$code, $json): Json {
                    $code = $status;

                    return $json;
                }
            );
            $json->method('setData')->willReturnCallback(function (mixed $data) use (&$code, $json): Json {
                $this->answers[] = ['code' => $code, 'data' => $data];

                return $json;
            });

            return $json;
        });

        return $factory;
    }

    /**
     * A small state
     *
     * @return array{scopes: list<array{id: string}>, settings: list<mixed>, items: array<string, mixed>}
     */
    private function state(): array
    {
        return ['scopes' => [['id' => 'default']], 'settings' => [], 'items' => ['test_item' => ['rows' => []]]];
    }
}
