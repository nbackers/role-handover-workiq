# Foundry: Gap Analyst (optional)

An optional Microsoft Foundry prompt agent that compares a published handover pack with the role's playbook template ([playbooks/category-manager.json](../playbooks/category-manager.json)) and lists missing areas as strict JSON.

| File | Purpose |
|---|---|
| [gap_analyst.py](gap_analyst.py) | Build the definition, create a version, call it. azure-ai-projects 2.12 shapes |
| [instructions.md](instructions.md) | The agent's instructions |
| [../schemas/gap-analysis.schema.json](../schemas/gap-analysis.schema.json) | Strict output schema (all properties required, no extras) |

## How it is used

1. After the manager publishes, the Handover Coordinator (or the manager skill) can ask for a gap analysis.
2. The agent gets the published pack (fenced as untrusted) and the playbook area ids. It never gets raw sources.
3. Its output goes through `applyGapAnalysis` in [src/gaps.js](../src/gaps.js):
   - code finds the areas with too few items first (`deterministicMissing`);
   - the agent can add areas, never remove them;
   - unknown area ids are dropped and flagged (`unknown_area:x`);
   - claiming a code-missing area is covered is flagged (`model_claimed_covered:x`);
   - prose or invalid JSON twice is a stop (`gap_analyst_invalid_output`), and the code findings still stand.
4. The manager sees the missing areas and questions and can update their gap answers before the successor accepts.

## Definition (azure-ai-projects 2.12)

```python
PromptAgentDefinition(
    model=..., instructions=..., temperature=0,
    tools=[WorkIQPreviewTool(project_connection_id=...)],   # preview at the time of writing
    text=PromptAgentDefinitionTextOptions(
        format=TextResponseFormatJsonSchema(name="gap_analysis", schema=..., strict=True)),
)
project = AIProjectClient(endpoint=..., credential=..., allow_preview=True)
project.agents.create_version(agent_name="handover-gap-analyst", definition=...)
openai = project.get_openai_client()
openai.responses.create(input=..., extra_body={"agent_reference": {"type": "agent_reference", "name": "handover-gap-analyst", "version": "..."}})
```

## Work IQ tool

`WorkIQPreviewTool` is **preview at the time of writing** and needs `allow_preview=True` on the client and a Work IQ project connection. It acts as the signed-in user, permission-trimmed. If the connection is not set, the agent is created without tools and works from the pack alone. Check the current Foundry documentation for availability, regions and the connection setup.

## Running

```powershell
python foundry\gap_analyst.py --dry-run         # no SDK needed, prints the spec
pip install "azure-ai-projects==2.12.*" azure-identity
$env:FOUNDRY_PROJECT_ENDPOINT = "${{FOUNDRY_PROJECT_ENDPOINT}}"
$env:GAP_ANALYST_MODEL = "${{GAP_ANALYST_MODEL}}"
python foundry\gap_analyst.py --provision
```

Not run against a live Foundry project in this repo. Pin the agent version that passes your evaluation through `GAP_ANALYST_VERSION`. For a fuller Foundry example with evaluations, see [foundry-supplier-onboarding](https://github.com/nbackers/foundry-supplier-onboarding).
