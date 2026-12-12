import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Stack,
  Inline,
  Heading,
  Text,
  Button,
  Lozenge,
  Label,
  Textfield,
  SectionMessage,
  Spinner,
  DynamicTable,
  Link,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const LEVEL_APPEARANCE = { P1: 'removed', P2: 'moved', P3: 'inprogress', P4: 'default' };

const App = () => {
  const [board, setBoard] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState('');
  const [brief, setBrief] = useState(null);
  const [filed, setFiled] = useState(null);

  const load = async (nextLine) => {
    setBusy(true);
    setError(null);
    try {
      const data = await invoke('board.load', nextLine ? { line: nextLine } : {});
      setBoard(data);
      setLine(data.line);
    } catch (e) {
      setError(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const buildBrief = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await invoke('board.brief', { projectKey: board?.project, line: board?.line });
      setBrief(result.markdown);
      setFiled(null);
    } catch (e) {
      setError(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  const fileBrief = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await invoke('board.fileBrief', { projectKey: board?.project, line: board?.line });
      setFiled(result.page);
    } catch (e) {
      setError(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  const rows = (board?.rows ?? []).map((row) => ({
    key: row.key,
    cells: [
      { key: 'level', content: <Lozenge appearance={LEVEL_APPEARANCE[row.level]}>{row.level}</Lozenge> },
      {
        key: 'issue',
        content: (
          <Stack space="space.050">
            <Text>{row.summary}</Text>
            <Text size="small" color="color.text.subtlest">
              {row.key} · {row.machine ? `machine ${row.machine}` : 'no machine tag'}
              {row.fault ? ` · fault ${row.fault}` : ''}
            </Text>
          </Stack>
        ),
      },
      { key: 'status', content: <Text>{row.status}</Text> },
      { key: 'owner', content: <Text>{row.assignee ?? 'unassigned'}</Text> },
      { key: 'age', content: <Text>{row.ageHours < 24 ? `${Math.round(row.ageHours)}h` : `${Math.round(row.ageHours / 24)}d`}</Text> },
      {
        key: 'why',
        content: (
          <Text size="small">
            {row.reasons?.length ? row.reasons.join(' ') : 'no risk signals'}
          </Text>
        ),
      },
    ],
  }));

  return (
    <Box padding="space.300">
      <Stack space="space.300">
        <Inline spread="space-between" alignBlock="center">
          <Stack space="space.050">
            <Heading as="h1">ShiftBaton — shift board</Heading>
            {board ? (
              <Text>
                {board.project} · {board.line} · {board.fromShift.name} ({board.fromShift.id}) →{' '}
                {board.toShift.name} ({board.toShift.id}) shift
              </Text>
            ) : (
              <Text>Loading the line…</Text>
            )}
          </Stack>
          <Inline space="space.100" alignBlock="center">
            <Textfield placeholder={board?.line ?? 'line-3'} value={line} onChange={(e) => setLine(e?.target?.value ?? '')} />
            <Button appearance="subtle" onClick={() => load(line)} isDisabled={busy}>
              Load line
            </Button>
          </Inline>
        </Inline>

        {error && (
          <SectionMessage appearance="error" title="Could not build the board">
            <Text>{error}</Text>
          </SectionMessage>
        )}

        {busy && !board && <Spinner size="medium" />}

        {board && (
          <Inline space="space.100">
            <Label label="In the queue">Open items</Label>
            <Lozenge appearance="removed">{board.counts.P1 ?? 0} P1</Lozenge>
            <Lozenge appearance="moved">{board.counts.P2 ?? 0} P2</Lozenge>
            <Lozenge appearance="inprogress">{board.counts.P3 ?? 0} P3</Lozenge>
            <Lozenge>{board.counts.P4 ?? 0} P4</Lozenge>
          </Inline>
        )}

        {board?.hint && (
          <SectionMessage appearance="warning" title="Teamwork Graph">
            <Text>{board.hint}</Text>
          </SectionMessage>
        )}

        {board && !board.rows.length && (
          <SectionMessage appearance="success" title="Nothing to hand over">
            <Text>
              No open item carries the {board.line} label. If you expected work here, check that the issues
              are labelled {board.line} in {board.project}.
            </Text>
          </SectionMessage>
        )}

        {!!rows.length && (
          <DynamicTable
            head={{
              cells: [
                { key: 'level', content: 'Risk', width: 8 },
                { key: 'issue', content: 'Work item' },
                { key: 'status', content: 'Status', width: 12 },
                { key: 'owner', content: 'Owner', width: 12 },
                { key: 'age', content: 'Open', width: 8 },
                { key: 'why', content: 'Why it ranks here' },
              ],
            }}
            rows={rows}
            rowsPerPage={10}
            isFixedSize
          />
        )}

        {board?.graph?.ok && !!board.graph.items?.length && (
          <Stack space="space.050">
            <Heading as="h4">Also on your plate (Teamwork Graph, all projects)</Heading>
            {board.graph.items.slice(0, 5).map((it) => (
              <Text key={it.key}>
                <Link href={it.url}>{it.key}</Link> {it.summary}{it.status ? ` - ${it.status}` : ''}
              </Text>
            ))}
          </Stack>
        )}

        <Inline space="space.100">
          <Button appearance="primary" onClick={buildBrief} isDisabled={busy || !board}>
            Build handoff brief
          </Button>
          <Button appearance="default" onClick={fileBrief} isDisabled={busy || !board}>
            File to Confluence
          </Button>
        </Inline>

        {brief && (
          <Box padding="space.200" backgroundColor="elevation.surface.sunken">
            <Stack space="space.100">
              <Heading as="h3">Handoff brief</Heading>
              <Text>{brief}</Text>
            </Stack>
          </Box>
        )}

        {filed && (
          <SectionMessage appearance="success" title="Filed to Confluence">
            <Text>{filed.url ?? `page id ${filed.pageId}`}</Text>
          </SectionMessage>
        )}
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
