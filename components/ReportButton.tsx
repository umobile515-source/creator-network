import { reportAction } from "@/app/(app)/actions";
import { REPORT_REASONS } from "@/lib/settings";
import Submit from "./Submit";
import { Options, Pop } from "./ui";

export default function ReportButton({ type, target, back }: { type: "USER" | "VIDEO" | "FEEDBACK" | "CAMPAIGN"; target: string; back: string }) {
  return (
    <Pop label="Report" title="Report to moderators">
      <form action={reportAction}>
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="target" value={target} />
        <input type="hidden" name="_back" value={back} />
        <label>Reason<select name="reason" required><Options items={REPORT_REASONS} /></select></label>
        <label>Details (optional)<textarea name="details" maxLength={1500} /></label>
        <Submit className="warn">Send report</Submit>
      </form>
      <p className="small muted">Press Escape or click the Report button again to close.</p>
    </Pop>
  );
}
