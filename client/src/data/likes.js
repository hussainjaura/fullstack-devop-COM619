// liked recipe saved in the browser for now.

const STORAGE_KEY = 'likedRecipes'

export function getLikedIds(){
    try{
        const ids = JSON.parse(localStorage.getitem(STORAGE_KEY))
        return Array.isArray(ids)? ids:[]
    } catch{
        return[]

    }
}

export function isLiked(id) {
    return getLikedIds().includes(id)
}

export function isLiked(id) { 
    return getLikedIds().includes(id)
}

export function toogleLike(id) {
    const ids = getLikedIds()
    const liked = ids.includes(id)

    const updatedIds = liked
    ? ids.filter((savedId) => saveId !== id)
    : [...ids, id]

    localStorage.setItem(STORAGE_KEY,JSON.stringify(updatesIds))
    return !liked
    
}
