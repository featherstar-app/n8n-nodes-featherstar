import type { IDataObject } from 'n8n-workflow';

/** A review as the nodes output it: the API's fields, the location it belongs to, and whether it has a public reply. */
export function shapeReview(review: IDataObject, location: string): IDataObject {
	return {
		...review,
		location,
		// A reply Google rejected is not public, so the review still counts as unanswered (as in the API's filter).
		answered: !!review.reply && review.reply_state !== 'rejected',
	};
}
