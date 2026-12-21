import { Fragment, type ReactNode } from "react";

// The subset of Markdown our legal texts use: headings, paragraphs, lists,
// bold and bare links. React escapes everything else.

function inline(text: string): ReactNode[] {
  return text
    .split(/(\*\*.+?\*\*|https:\/\/[^\s),]*[^\s),.])/g)
    .map((part, i) => {
      const key = `${i}-${part.slice(0, 12)}`;
      if (part.startsWith("**"))
        return <strong key={key}>{part.slice(2, -2)}</strong>;
      if (part.startsWith("https://"))
        return (
          <a key={key} href={part} className="link break-words">
            {part}
          </a>
        );
      return <Fragment key={key}>{part}</Fragment>;
    });
}

export function Markdown({ text }: { text: string }) {
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <div className="space-y-4">
      {blocks.map((block, i) => {
        const key = `${i}-${block.slice(0, 24)}`;
        const heading = /^(#{1,2}) (.+)$/.exec(block);
        if (heading?.[1] === "#")
          return (
            <h1 key={key} className="pb-2 text-4xl">
              {heading[2]}
            </h1>
          );
        if (heading)
          return (
            <h2 key={key} className="pt-4 text-2xl">
              {heading[2]}
            </h2>
          );
        if (block.startsWith("- "))
          return (
            <ul key={key} className="list-disc space-y-1.5 pl-5">
              {block.split("\n").map((line) => (
                <li key={line}>{inline(line.slice(2))}</li>
              ))}
            </ul>
          );
        return <p key={key}>{inline(block)}</p>;
      })}
    </div>
  );
}
