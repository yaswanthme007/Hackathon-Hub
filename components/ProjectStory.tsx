import type { Story, WinnerCard } from '@/lib/vault/queries';
import { youtubeId } from '@/lib/vault/check';
import { readLabel } from '@/lib/vault/show';
import { StoryView } from './StoryView';

/** The video and write-up of one project, or a plain sentence on where to read it instead. */
export function ProjectStory({ project, story }: { project: WinnerCard; story: Story | null }) {
  const video = youtubeId(project.links.video);
  const link = 'font-semibold text-link hover:underline';
  return (
    <div className="space-y-5">
      {video && (
        <iframe src={`https://www.youtube-nocookie.com/embed/${video}`} title={`Video of ${project.title}`} loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
          className="aspect-video w-full max-w-2xl rounded-md border border-line bg-flap" />
      )}
      {story ? (
        <>
          <p className="text-sm text-muted">Written by the team. From <a href={story.page} target="_blank" rel="noopener noreferrer" className={link}>{story.label}</a>.</p>
          <StoryView blocks={story.blocks} />
        </>
      ) : (
        <p className="max-w-prose text-muted">
          {project.links.project?.includes('devpost.com')
            ? <>The write-up is on Devpost, which does not let other apps show it. <a href={project.links.project} target="_blank" rel="noopener noreferrer" className={link}>Read it on Devpost</a>.</>
            : project.links.project ? <>There is no write-up to show here. <a href={project.links.project} target="_blank" rel="noopener noreferrer" className={link}>Open the {readLabel(project.links.project)}</a>.</>
            : project.links.announcement ? <>There is no write-up to show here. <a href={project.links.announcement} target="_blank" rel="noopener noreferrer" className={link}>Read about it on the announcement</a>.</>
            : 'There is no write-up to show here.'}
        </p>
      )}
    </div>
  );
}
