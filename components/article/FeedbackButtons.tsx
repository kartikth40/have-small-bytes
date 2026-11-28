import { CommentButton } from '../CommentButton'
import { LikeButton } from '../LikeButton'
import { ShareButton } from '../ShareButton'

export type FeedbackButtonsProps = {
  postId: string
  title: string
  likes: boolean
  share: boolean
  /** Comment count, or null when comments are disabled. */
  commentCount: number | null
  likeCount: number
  shareCount: number
}

/** Like, comment and share as compact icon buttons with counts. */
export function FeedbackButtons({ postId, title, likes, share, commentCount, likeCount, shareCount }: FeedbackButtonsProps) {
  return (
    <>
      {likes ? <LikeButton postId={postId} initialCount={likeCount} /> : null}
      {commentCount !== null ? <CommentButton count={commentCount} /> : null}
      {share ? <ShareButton postId={postId} title={title} initialCount={shareCount} /> : null}
    </>
  )
}
