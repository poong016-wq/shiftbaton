import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Stack,
  Inline,
  Heading,
  Text,
  Button,
  Label,
  Textfield,
  SectionMessage,
  Spinner,
  Lozenge,
  useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const Panel = () => {
  const context = useProductContext();
  const issueKey = context?.extension?.issue?.key;
  const [data, setData] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => {
    if (!issueKey) return;
    invoke('issue.continuity', { issueKey })
      .then(setData)
      .catch((e) => setError(e?.message ?? String(e)));
  }, [issueKey]);

  const handOver = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await invoke('issue.markCarryover', { issueKey, note });
      setDone(result);
    } catch (e) {
      setError(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!issueKey) return <Text>Open this panel on a work item.</Text>;
  if (error) {
    return (
      <SectionMessage appearance="error" title="Continuity check failed">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!data) return <Spinner size="small" />;

  return (
    <Box>
      <Stack space="space.200">
        <Heading as="h3">Continuity</Heading>

        <Inline space="space.100">
          <Lozenge>{data.issue.machine ? `machine ${data.issue.machine}` : 'no machine tag'}</Lozenge>
          <Lozenge>{data.issue.fault ? `fault ${data.issue.fault}` : 'no fault tag'}</Lozenge>
        </Inline>

        {data.resolvedCount ? (
          <Text>
            This machine+fault pair has been closed {data.resolvedCount} time(s) before
            {data.medianHours ? `, median ${data.medianHours}h from open to close` : ''}. The next shift should not
            start from zero.
          </Text>
        ) : (
          <Text>No earlier closed item with the same machine and fault tags. This one is new.</Text>
        )}

        {!!data.similar?.length && (
          <Stack space="space.100">
            <Label label="Prior occurrences">Earlier occurrences</Label>
            {data.similar.map((s) => (
              <Box key={s.key} padding="space.100" backgroundColor="elevation.surface.sunken">
                <Stack space="space.050">
                  <Text>
                    {s.key} · {s.summary}
                  </Text>
                  <Text size="small" color="color.text.subtlest">
                    {s.status}
                    {s.resolution ? ` — last note: ${s.resolution}` : ''}
                  </Text>
                </Stack>
              </Box>
            ))}
          </Stack>
        )}

        <Text size="small" color="color.text.subtlest">
          {data.standardWork}
        </Text>

        {done ? (
          <SectionMessage appearance="success" title="Handed to the next shift">
            <Text>{done.comment}</Text>
          </SectionMessage>
        ) : (
          <Stack space="space.100">
            <Label label="Handoff">Hand over to the next shift</Label>
            <Textfield
              placeholder="Next action for the incoming shift (one line)"
              value={note}
              onChange={(e) => setNote(e?.target?.value ?? '')}
            />
            <Button appearance="primary" onClick={handOver} isDisabled={busy}>
              Mark as carry-over
            </Button>
          </Stack>
        )}
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <Panel />
  </React.StrictMode>,
);
